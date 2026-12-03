-- Speed plaza template listing / search (shared_to_plaza = true only).
-- Author: Mike

create index if not exists projects_shared_to_plaza_at_idx
  on public.projects (shared_to_plaza_at desc nulls last)
  where shared_to_plaza = true and status <> 'trashed';
