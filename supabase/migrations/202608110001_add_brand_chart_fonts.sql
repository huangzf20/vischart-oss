-- Brand chart role fontFamily overrides (CSS strings).
-- Author: Mike

alter table public.brands
  add column if not exists chart_fonts jsonb not null default '{}'::jsonb;
