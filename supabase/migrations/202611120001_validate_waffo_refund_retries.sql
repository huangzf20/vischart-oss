begin;

-- Serialize events for the same checkout and commit the balance and ledger together.
create or replace function public.apply_waffo_credit_event(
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
    -- A retry must agree with the refund already written to the ledger.
    if not exists (
      select 1 from public.credit_topup_refunds
      where environment = p_environment and waffo_refund_id = p_refund
        and topup_id = p_intent and amount_cents = p_refund_amount
    ) then
      raise exception 'Waffo refund conflicts with a recorded refund';
    end if;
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

commit;
