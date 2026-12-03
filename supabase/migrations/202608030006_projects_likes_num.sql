-- Denormalized plaza like count on projects (idempotent if 005 already added it).
-- Author: Mike

alter table public.projects
  add column if not exists likes_num integer not null default 0;

alter table public.projects
  drop constraint if exists projects_likes_num_check;

alter table public.projects
  add constraint projects_likes_num_check
  check (likes_num >= 0);

update public.projects p
set likes_num = coalesce(counts.like_count, 0)
from (
  select project_id, count(*)::integer as like_count
  from public.plaza_template_likes
  group by project_id
) counts
where p.id = counts.project_id;

create index if not exists projects_plaza_likes_num_idx
  on public.projects (likes_num desc, shared_to_plaza_at desc nulls last)
  where shared_to_plaza = true and status <> 'trashed';
