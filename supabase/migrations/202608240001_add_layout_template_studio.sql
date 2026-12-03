-- Studio-authored layout templates: provenance columns plus a public-read bucket
-- for the static imagery baked into a template document.
-- Author: Mike

alter table public.layout_templates
  add column if not exists source text not null default 'seed';

alter table public.layout_templates
  drop constraint if exists layout_templates_source_check;

alter table public.layout_templates
  add constraint layout_templates_source_check
  check (source in ('seed', 'studio'));

-- The description / reference brief the template was authored from.
alter table public.layout_templates
  add column if not exists brief text;

create index if not exists layout_templates_source_updated_at_idx
  on public.layout_templates (source, updated_at desc);

-- Template imagery must be public-read: a template document is copied into every
-- canvas it generates, so anonymous share and plaza viewers load the same object
-- URLs. Writes stay service-role only, hence no insert/update/delete policy.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'layout-template-assets',
  'layout-template-assets',
  true,
  20971520,
  array['image/png', 'image/jpeg', 'image/webp', 'image/svg+xml']
)
on conflict (id) do update set
  public = true,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Anyone can read layout template assets" on storage.objects;
create policy "Anyone can read layout template assets"
  on storage.objects for select
  using (bucket_id = 'layout-template-assets');
