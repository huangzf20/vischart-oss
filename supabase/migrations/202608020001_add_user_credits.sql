-- Credits balance lives on profiles; AI spending history lives in ai_request_logs.
-- Author: Mike

-- Add the column with default 0 first so existing accounts start empty, then
-- switch the default to 100 so only newly created profiles receive the grant.
alter table public.profiles
  add column if not exists credits integer not null default 0;

alter table public.profiles
  alter column credits set default 100;

-- Balances may go negative when an async compose run settles above its
-- reservation. A negative balance blocks every new AI request until topped up.
create table if not exists public.ai_request_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  request_type text not null check (
    request_type in (
      'text_rewrite',
      'chart_assistant',
      'image_generate',
      'image_edit',
      'compose_pages'
    )
  ),
  status text not null check (status in ('succeeded', 'failed')),
  credits_spent integer not null default 0,
  quantity integer not null default 1,
  job_id uuid,
  error_code text,
  error_message text,
  created_at timestamptz not null default timezone('utc', now())
);

create index if not exists ai_request_logs_user_created_idx
  on public.ai_request_logs (user_id, created_at desc);

-- Compose settles from a retryable workflow step; the unique job id makes the
-- settlement insert the idempotency guard for the balance adjustment.
create unique index if not exists ai_request_logs_job_id_key
  on public.ai_request_logs (job_id)
  where job_id is not null;

alter table public.ai_request_logs enable row level security;

drop policy if exists "Users can view their own ai request logs" on public.ai_request_logs;
create policy "Users can view their own ai request logs"
  on public.ai_request_logs for select using ((select auth.uid()) = user_id);

-- Conditional update keeps the balance check and the debit in one atomic
-- statement so concurrent AI requests cannot both pass the check.
-- Returns the new balance, or null when the balance is insufficient.
create or replace function public.spend_user_credits(p_user_id uuid, p_amount integer)
returns integer
language plpgsql
security definer set search_path = public
as $$
declare
  new_balance integer;
begin
  if p_amount <= 0 then
    select credits into new_balance from public.profiles where id = p_user_id;
    return new_balance;
  end if;

  update public.profiles
    set credits = credits - p_amount
    where id = p_user_id and credits >= p_amount
    returning credits into new_balance;

  return new_balance;
end;
$$;

-- Unconditional adjustment for refunds and compose top-up settlement.
-- Allows the balance to go negative.
create or replace function public.adjust_user_credits(p_user_id uuid, p_delta integer)
returns integer
language plpgsql
security definer set search_path = public
as $$
declare
  new_balance integer;
begin
  update public.profiles
    set credits = credits + p_delta
    where id = p_user_id
    returning credits into new_balance;

  return new_balance;
end;
$$;

revoke all on function public.spend_user_credits(uuid, integer) from public, anon, authenticated;
revoke all on function public.adjust_user_credits(uuid, integer) from public, anon, authenticated;
grant execute on function public.spend_user_credits(uuid, integer) to service_role;
grant execute on function public.adjust_user_credits(uuid, integer) to service_role;
