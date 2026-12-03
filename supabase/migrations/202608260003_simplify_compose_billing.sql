-- Replace the previously deployed Compose state machine with the pragmatic
-- settlement, claim, and stale-job recovery flow.
-- Author: Mike

do $$
declare
  v_function record;
begin
  for v_function in
    select p.oid::regprocedure::text as signature
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.proname = any(array[
        'begin_compose_generation',
        'begin_compose_regeneration',
        'claim_compose_generation',
        'finalize_compose_generation',
        'lookup_compose_generation',
        'mark_compose_enqueue_unknown',
        'prepare_compose_enqueue',
        'record_compose_generation_run'
      ])
  loop
    execute format('drop function if exists %s', v_function.signature);
  end loop;
end
$$;

drop index if exists public.generation_jobs_user_request_key_key;

update public.generation_jobs
set status = 'queued'
where status = 'enqueue_unknown';

alter table public.generation_jobs
  drop constraint if exists generation_jobs_status_check;
alter table public.generation_jobs
  add constraint generation_jobs_status_check
  check (status in ('queued', 'running', 'succeeded', 'failed'));

alter table public.generation_jobs
  drop column if exists request_key,
  drop column if exists billing_status,
  drop column if exists run_id,
  drop column if exists started_at,
  drop column if exists claim_token;

alter table public.generation_jobs
  add column if not exists reserved_credits integer not null default 0;

alter table public.generation_jobs
  drop constraint if exists generation_jobs_reserved_credits_check;
alter table public.generation_jobs
  add constraint generation_jobs_reserved_credits_check
  check (reserved_credits >= 0);

create or replace function public.settle_compose_credits(
  p_user_id uuid,
  p_job_id uuid,
  p_success boolean,
  p_actual_pages integer,
  p_failure_stage text,
  p_warnings jsonb,
  p_error_code text,
  p_error_message text
)
returns table (
  settled boolean,
  balance integer,
  job_status text
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_cost integer;
  v_job public.generation_jobs%rowtype;
  v_project_status text;
begin
  if p_user_id is null
    or p_job_id is null
    or p_success is null
    or p_failure_stage not in ('before_start', 'workflow')
    or (p_warnings is not null and jsonb_typeof(p_warnings) <> 'array')
  then
    raise exception 'invalid Compose settlement input' using errcode = '22023';
  end if;

  select *
  into v_job
  from public.generation_jobs
  where id = p_job_id and user_id = p_user_id
  for update;

  if not found then
    raise exception 'Compose job not found' using errcode = 'P0002';
  end if;

  select credits into balance from public.profiles where id = p_user_id;

  if exists (
    select 1 from public.ai_request_logs where job_id = p_job_id
  ) then
    settled := false;
    job_status := v_job.status;
    return next;
    return;
  end if;

  select status into v_project_status
  from public.projects
  where id = v_job.project_id and user_id = p_user_id;

  if p_success and v_project_status = 'trashed' then
    p_success := false;
    p_error_code := 'GENERATION_FAILED';
    p_error_message := 'Generation was cancelled.';
  end if;

  if p_success then
    if v_job.status <> 'running'
      or p_actual_pages is null
      or p_actual_pages < 1
      or p_actual_pages > 12
    then
      raise exception 'invalid successful Compose settlement' using errcode = '22023';
    end if;

    v_cost := p_actual_pages * 50;
    if v_cost > v_job.reserved_credits then
      raise exception 'Compose cost exceeds reservation' using errcode = '22023';
    end if;

    update public.profiles
    set credits = credits + (v_job.reserved_credits - v_cost)
    where id = p_user_id
    returning credits into balance;

    insert into public.ai_request_logs (
      user_id, request_type, status, credits_spent, quantity, job_id
    )
    values (
      p_user_id, 'compose_pages', 'succeeded', v_cost, p_actual_pages, p_job_id
    );

    update public.generation_jobs
    set error_code = null,
      error_message = null,
      progress = 100,
      stage = 'done',
      status = 'succeeded',
      warnings = coalesce(p_warnings, '[]'::jsonb)
    where id = p_job_id;

    update public.projects
    set status = 'draft'
    where id = v_job.project_id
      and user_id = p_user_id
      and status = 'generating';

    settled := true;
    job_status := 'succeeded';
    return next;
    return;
  end if;

  if (p_failure_stage = 'before_start' and v_job.status <> 'queued')
    or (p_failure_stage = 'workflow' and v_job.status <> 'running')
  then
    settled := false;
    job_status := v_job.status;
    return next;
    return;
  end if;

  update public.profiles
  set credits = credits + v_job.reserved_credits
  where id = p_user_id
  returning credits into balance;

  insert into public.ai_request_logs (
    user_id,
    request_type,
    status,
    credits_spent,
    quantity,
    job_id,
    error_code,
    error_message
  )
  values (
    p_user_id,
    'compose_pages',
    'failed',
    0,
    0,
    p_job_id,
    coalesce(p_error_code, 'GENERATION_FAILED'),
    coalesce(p_error_message, 'Generation failed.')
  );

  update public.generation_jobs
  set error_code = coalesce(p_error_code, 'GENERATION_FAILED'),
    error_message = coalesce(p_error_message, 'Generation failed.'),
    stage = 'failed',
    status = 'failed',
    warnings = coalesce(p_warnings, '[]'::jsonb)
  where id = p_job_id;

  update public.projects
  set status = 'failed'
  where id = v_job.project_id
    and user_id = p_user_id
    and status <> 'trashed';

  settled := true;
  job_status := 'failed';
  return next;
end;
$$;

create or replace function public.claim_compose_job(
  p_user_id uuid,
  p_job_id uuid
)
returns table (claimed boolean)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_status text;
begin
  update public.generation_jobs
  set status = 'running',
    stage = 'starting'
  where id = p_job_id
    and user_id = p_user_id
    and status = 'queued'
  returning status into v_status;

  if found then
    claimed := true;
  else
    select status into v_status
    from public.generation_jobs
    where id = p_job_id and user_id = p_user_id;
    claimed := v_status = 'running';
  end if;
  return next;
end;
$$;

create or replace function public.reap_stale_compose_jobs()
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_count integer := 0;
  v_job public.generation_jobs%rowtype;
begin
  for v_job in
    select *
    from public.generation_jobs
    where status in ('queued', 'running')
      and reserved_credits > 0
      and updated_at < timezone('utc', now()) - interval '15 minutes'
    for update skip locked
  loop
    if exists (
      select 1 from public.ai_request_logs where job_id = v_job.id
    ) then
      continue;
    end if;

    update public.profiles
    set credits = credits + v_job.reserved_credits
    where id = v_job.user_id;

    insert into public.ai_request_logs (
      user_id, request_type, status, credits_spent, quantity, job_id,
      error_code, error_message
    )
    values (
      v_job.user_id, 'compose_pages', 'failed', 0, 0, v_job.id,
      'GENERATION_FAILED', 'Generation timed out. Please try again.'
    );

    update public.generation_jobs
    set status = 'failed',
      stage = 'failed',
      error_code = 'GENERATION_FAILED',
      error_message = 'Generation timed out. Please try again.'
    where id = v_job.id;

    update public.projects
    set status = 'failed'
    where id = v_job.project_id and status <> 'trashed';

    v_count := v_count + 1;
  end loop;
  return v_count;
end;
$$;

revoke all on function public.settle_compose_credits(
  uuid, uuid, boolean, integer, text, jsonb, text, text
) from public, anon, authenticated;
grant execute on function public.settle_compose_credits(
  uuid, uuid, boolean, integer, text, jsonb, text, text
) to service_role;

revoke all on function public.claim_compose_job(uuid, uuid)
  from public, anon, authenticated;
grant execute on function public.claim_compose_job(uuid, uuid)
  to service_role;

revoke all on function public.reap_stale_compose_jobs()
  from public, anon, authenticated;
grant execute on function public.reap_stale_compose_jobs()
  to service_role;

create extension if not exists pg_cron;

do $$
declare
  v_job_id bigint;
begin
  select jobid into v_job_id
  from cron.job
  where jobname = 'reap-stale-compose-jobs';

  if v_job_id is not null then
    perform cron.unschedule(v_job_id);
  end if;

  perform cron.schedule(
    'reap-stale-compose-jobs',
    '* * * * *',
    'select public.reap_stale_compose_jobs()'
  );
end
$$;
