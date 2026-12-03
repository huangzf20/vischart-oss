-- LayoutTemplate v2 matcher columns: use_case / style_name, disable legacy rows.
-- Author: Mike

alter table public.layout_templates
  add column if not exists use_case text;

alter table public.layout_templates
  add column if not exists style_name text;

alter table public.layout_templates
  drop constraint if exists layout_templates_use_case_check;

alter table public.layout_templates
  add constraint layout_templates_use_case_check
  check (use_case is null or use_case in ('business', 'marketing', 'report', 'promotion'));

-- v1 rows stay in the table for studio history but must not be selected by Compose.
update public.layout_templates
set enabled = false
where version < 2
  and enabled = true;

drop index if exists layout_templates_match_idx;

create index if not exists layout_templates_v2_match_idx
  on public.layout_templates (project_type, enabled, version, artboard_width, artboard_height);
