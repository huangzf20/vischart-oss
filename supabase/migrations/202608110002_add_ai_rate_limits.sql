-- Per-user fixed-window rate limiting for AI endpoints.
--
-- ai_request_logs cannot serve as the counter: it is written after the work
-- finishes, so a burst of concurrent requests all pass the check before any of
-- them is recorded. This table is incremented before the model call instead.
-- Author: Mike

create table if not exists public.ai_rate_limits (
  user_id uuid not null references public.profiles(id) on delete cascade,
  bucket text not null,
  window_start timestamptz not null,
  request_count integer not null default 0,
  primary key (user_id, bucket, window_start)
);

create index if not exists ai_rate_limits_window_start_idx
  on public.ai_rate_limits (window_start);

alter table public.ai_rate_limits enable row level security;
-- No policies: the service role bypasses RLS and clients never read this table.

/**
 * Increments the caller's counter for the current window and reports whether
 * the request is still within budget. The insert/update is one statement so
 * concurrent requests cannot both observe a stale count.
 */
create or replace function public.consume_ai_rate_limit(
  p_user_id uuid,
  p_bucket text,
  p_limit integer,
  p_window_seconds integer
)
returns boolean
language plpgsql
security definer set search_path = public
as $$
declare
  v_window_start timestamptz;
  v_count integer;
begin
  if p_limit <= 0 or p_window_seconds <= 0 then
    return true;
  end if;

  v_window_start := to_timestamp(
    floor(extract(epoch from clock_timestamp()) / p_window_seconds) * p_window_seconds
  );

  insert into public.ai_rate_limits (user_id, bucket, window_start, request_count)
  values (p_user_id, p_bucket, v_window_start, 1)
  on conflict (user_id, bucket, window_start)
  do update set request_count = public.ai_rate_limits.request_count + 1
  returning request_count into v_count;

  -- Opportunistic pruning keeps the table from growing without a scheduled job.
  if random() < 0.005 then
    delete from public.ai_rate_limits
    where window_start < clock_timestamp() - interval '1 day';
  end if;

  return v_count <= p_limit;
end;
$$;

revoke all on function public.consume_ai_rate_limit(uuid, text, integer, integer)
  from public, anon, authenticated;
grant execute on function public.consume_ai_rate_limit(uuid, text, integer, integer)
  to service_role;
