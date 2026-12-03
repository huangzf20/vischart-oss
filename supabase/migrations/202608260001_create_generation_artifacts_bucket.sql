-- Service-only temporary inputs, plans, pages, blueprints, and drafts.
-- Deliberately no storage.objects policies: service_role bypasses RLS, while
-- authenticated and anon clients receive no access.
-- Author: Mike

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'generation-artifacts',
  'generation-artifacts',
  false,
  52428800,
  array['application/json', 'image/png']
)
on conflict (id) do update
set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;
