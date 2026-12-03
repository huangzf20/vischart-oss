begin;

create table public.credit_topups (
  id uuid primary key,
  user_id uuid not null references public.profiles(id) on delete cascade,
  environment text not null check (environment in ('test', 'prod')),
  product_id text not null,
  credits integer not null check (credits > 0),
  subtotal_cents integer not null check (subtotal_cents > 0),
  total_cents integer check (total_cents >= subtotal_cents),
  refunded_cents integer not null default 0 check (refunded_cents >= 0 and refunded_cents <= total_cents),
  waffo_order_id text,
  waffo_payment_id text,
  created_at timestamptz not null default now(),
  paid_at timestamptz,
  unique (environment, waffo_order_id),
  unique (environment, waffo_payment_id)
);

create index credit_topups_user_id_idx on public.credit_topups (user_id);

create table public.credit_topup_refunds (
  environment text not null,
  waffo_refund_id text not null,
  topup_id uuid not null references public.credit_topups(id) on delete cascade,
  amount_cents integer not null check (amount_cents > 0),
  primary key (environment, waffo_refund_id)
);

create index credit_topup_refunds_topup_id_idx on public.credit_topup_refunds (topup_id);

alter table public.credit_topups enable row level security;
alter table public.credit_topup_refunds enable row level security;
revoke all on public.credit_topups, public.credit_topup_refunds from public, anon, authenticated;
grant select, insert on public.credit_topups to service_role;

-- Serialize events for the same checkout and commit the balance and ledger together.
create function public.apply_waffo_credit_event(
  p_intent uuid,
  p_environment text,
  p_order text,
  p_payment text,
  p_payment_subtotal integer,
  p_payment_total integer,
  p_refund text,
  p_refund_amount integer
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  topup public.credit_topups%rowtype;
  new_refunded_cents integer;
  revoke_credits integer;
begin
  select * into topup from public.credit_topups
    where id = p_intent and environment = p_environment for update;
  if not found then
    -- The user may have deleted their account after opening checkout.
    return;
  end if;

  if p_order is null or p_payment is null or
     (topup.waffo_order_id is not null and topup.waffo_order_id <> p_order) or
     (topup.waffo_payment_id is not null and topup.waffo_payment_id <> p_payment) then
    raise exception 'Waffo event does not match the checkout payment';
  end if;

  if p_refund is null then
    if p_payment_subtotal is distinct from topup.subtotal_cents or
       p_payment_total is null or p_payment_total < p_payment_subtotal or
       p_payment_total < topup.refunded_cents then
      raise exception 'Waffo payment amount differs from checkout intent';
    end if;
    if topup.paid_at is not null then
      if topup.total_cents = p_payment_total then
        return;
      end if;
      raise exception 'Waffo payment conflicts with a settled checkout';
    end if;

    update public.credit_topups set
      waffo_order_id = p_order,
      waffo_payment_id = p_payment,
      total_cents = p_payment_total,
      paid_at = now()
      where id = p_intent;
    -- Delivery order is not guaranteed. Apply any refunds received first.
    revoke_credits := (topup.credits::bigint * topup.refunded_cents / p_payment_total)::integer;
    update public.profiles set credits = credits + topup.credits - revoke_credits
      where id = topup.user_id;
    return;
  end if;

  if p_refund_amount is null or p_refund_amount <= 0 then
    raise exception 'Waffo refund amount must be positive';
  end if;

  insert into public.credit_topup_refunds (environment, waffo_refund_id, topup_id, amount_cents)
    values (p_environment, p_refund, p_intent, p_refund_amount)
    on conflict (environment, waffo_refund_id) do nothing;
  if not found then
    return;
  end if;

  new_refunded_cents := topup.refunded_cents + p_refund_amount;
  if new_refunded_cents > topup.total_cents then
    raise exception 'Waffo refunds exceed the original charge';
  end if;

  update public.credit_topups set
    waffo_order_id = p_order,
    waffo_payment_id = p_payment,
    refunded_cents = new_refunded_cents
    where id = p_intent;

  if topup.paid_at is not null then
    revoke_credits := (
      (topup.credits::bigint * new_refunded_cents / topup.total_cents) -
      (topup.credits::bigint * topup.refunded_cents / topup.total_cents)
    )::integer;
    update public.profiles set credits = credits - revoke_credits where id = topup.user_id;
  end if;
end;
$$;

revoke all on function public.apply_waffo_credit_event(uuid, text, text, text, integer, integer, text, integer)
  from public, anon, authenticated;
grant execute on function public.apply_waffo_credit_event(uuid, text, text, text, integer, integer, text, integer)
  to service_role;

commit;
