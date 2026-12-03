-- Brand defaults for map chart regions.
-- Author: Mike

alter table public.brands
  add column if not exists map_area_color text,
  add column if not exists map_border_color text;
