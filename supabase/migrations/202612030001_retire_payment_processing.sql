-- Retire payment settlement on self-hosted instances while retaining past records.
drop function if exists public.apply_waffo_credit_event(uuid, text, text, text, integer, integer, text, integer);
revoke insert on public.credit_topups from service_role;
