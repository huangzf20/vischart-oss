-- Drop the seed/studio provenance split. Every layout template is now authored
-- in the studio, so there is no second owner a row could belong to and nothing
-- for the column to discriminate.
-- Author: Mike

drop index if exists layout_templates_source_updated_at_idx;

alter table public.layout_templates
  drop constraint if exists layout_templates_source_check;

alter table public.layout_templates
  drop column if exists source;

create index if not exists layout_templates_updated_at_idx
  on public.layout_templates (updated_at desc);
