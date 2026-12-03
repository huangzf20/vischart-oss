-- Bind the active Brand selection to each project.
-- Preset ids are not UUIDs in public.brands, so brand_id is plain text (no FK).
-- Author: Mike

alter table public.projects
  add column if not exists brand_kind text
    check (brand_kind is null or brand_kind in ('preset', 'custom')),
  add column if not exists brand_id text;

alter table public.projects
  drop constraint if exists projects_brand_selection_pair_check;

alter table public.projects
  add constraint projects_brand_selection_pair_check
  check (
    (brand_kind is null and brand_id is null)
    or (
      brand_kind is not null
      and brand_id is not null
      and length(btrim(brand_id)) > 0
    )
  );
