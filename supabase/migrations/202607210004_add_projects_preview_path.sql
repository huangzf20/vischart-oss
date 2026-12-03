-- Project list preview image path (first-slide raster, uploaded async on save).
-- Author: Mike

alter table public.projects
  add column if not exists preview_path text;

-- Previews are JPEG in the same private bucket as canvas JSON.
update storage.buckets
set allowed_mime_types = array['application/json', 'image/jpeg', 'image/png']
where id = 'canvas-documents';
