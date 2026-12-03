-- gpt-image-2 blueprints often arrive as JPEG, not PNG.
-- Author: Mike

update storage.buckets
set allowed_mime_types = array[
  'application/json',
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/svg+xml'
]
where id = 'generation-artifacts';
