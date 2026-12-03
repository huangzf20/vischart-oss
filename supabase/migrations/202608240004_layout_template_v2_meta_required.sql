-- v2 rows must carry the matcher metadata Compose selects on. Nullable columns
-- would let a partial write become a row that `rowToLayoutTemplate` silently
-- rejects, making the template invisible instead of loudly broken.
-- Author: Mike

alter table public.layout_templates
  drop constraint if exists layout_templates_v2_meta_check;

alter table public.layout_templates
  add constraint layout_templates_v2_meta_check
  check (
    version < 2
    or (use_case is not null and style_name is not null)
  );
