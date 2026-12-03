-- Soft-delete flag for user_assets. List UIs hide deleted rows; storage
-- paths remain readable so canvases that already reference them keep working.
-- Author: Mike

alter table public.user_assets
  add column if not exists deleted_at timestamptz;

create index if not exists user_assets_user_id_source_active_created_at_idx
  on public.user_assets (user_id, source, created_at desc)
  where deleted_at is null;
