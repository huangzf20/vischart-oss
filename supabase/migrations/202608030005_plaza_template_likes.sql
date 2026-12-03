-- Plaza likes: junction for "liked by me", denormalized likes_num on projects for list sort.
-- Author: Mike

alter table public.projects
  add column if not exists likes_num integer not null default 0;

alter table public.projects
  drop constraint if exists projects_likes_num_check;

alter table public.projects
  add constraint projects_likes_num_check
  check (likes_num >= 0);

create table if not exists public.plaza_template_likes (
  project_id uuid not null references public.projects(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default timezone('utc', now()),
  primary key (project_id, user_id)
);

create index if not exists plaza_template_likes_user_id_idx
  on public.plaza_template_likes (user_id, created_at desc);

create index if not exists plaza_template_likes_project_id_idx
  on public.plaza_template_likes (project_id);

-- Keep denormalized counts in sync with any pre-existing junction rows.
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

alter table public.plaza_template_likes enable row level security;

-- Service-role API owns reads/writes; no anon/authenticated policies on purpose.
