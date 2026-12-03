-- Projects + generation jobs for async AI creation and list-page progress.
-- Author: Mike

create table if not exists public.projects (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  name text not null,
  type text not null check (type in ('poster', 'deck')),
  status text not null check (status in ('generating', 'draft', 'exported', 'failed', 'trashed')),
  source text not null check (source in ('ai', 'template', 'blank')),
  accent text not null default '#4285f4',
  thumbnail text not null default 'market'
    check (thumbnail in ('market', 'deck', 'ranking', 'finance', 'storm', 'retail')),
  document_path text,
  created_at timestamptz not null default timezone('utc', now()),
  edited_at timestamptz not null default timezone('utc', now())
);

create index if not exists projects_user_id_edited_at_idx
  on public.projects (user_id, edited_at desc);

create table if not exists public.generation_jobs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  project_id uuid not null references public.projects(id) on delete cascade,
  status text not null check (status in ('queued', 'running', 'succeeded', 'failed')),
  stage text not null default 'queued',
  progress integer not null default 0 check (progress >= 0 and progress <= 100),
  warnings jsonb not null default '[]'::jsonb,
  error_code text,
  error_message text,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index if not exists generation_jobs_user_id_status_idx
  on public.generation_jobs (user_id, status);

create index if not exists generation_jobs_project_id_idx
  on public.generation_jobs (project_id);

alter table public.projects enable row level security;
alter table public.generation_jobs enable row level security;

create policy "Users can view their own projects"
  on public.projects for select using ((select auth.uid()) = user_id);
create policy "Users can create their own projects"
  on public.projects for insert with check ((select auth.uid()) = user_id);
create policy "Users can update their own projects"
  on public.projects for update
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
create policy "Users can delete their own projects"
  on public.projects for delete using ((select auth.uid()) = user_id);

create policy "Users can view their own generation jobs"
  on public.generation_jobs for select using ((select auth.uid()) = user_id);

create or replace function public.set_projects_edited_at()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.edited_at = timezone('utc', now());
  return new;
end;
$$;

drop trigger if exists set_projects_edited_at on public.projects;
create trigger set_projects_edited_at before update on public.projects
  for each row execute procedure public.set_projects_edited_at();

drop trigger if exists set_generation_jobs_updated_at on public.generation_jobs;
create trigger set_generation_jobs_updated_at before update on public.generation_jobs
  for each row execute procedure public.set_updated_at();

-- Realtime progress for generation jobs.
alter publication supabase_realtime add table public.generation_jobs;

-- Private storage for canvas documents (JSON, may include base64 images).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'canvas-documents',
  'canvas-documents',
  false,
  52428800,
  array['application/json']
)
on conflict (id) do nothing;

create policy "Users can read their own canvas documents"
  on storage.objects for select
  using (
    bucket_id = 'canvas-documents'
    and (select auth.uid())::text = (storage.foldername(name))[1]
  );

create policy "Users can upload their own canvas documents"
  on storage.objects for insert
  with check (
    bucket_id = 'canvas-documents'
    and (select auth.uid())::text = (storage.foldername(name))[1]
  );

create policy "Users can update their own canvas documents"
  on storage.objects for update
  using (
    bucket_id = 'canvas-documents'
    and (select auth.uid())::text = (storage.foldername(name))[1]
  )
  with check (
    bucket_id = 'canvas-documents'
    and (select auth.uid())::text = (storage.foldername(name))[1]
  );

create policy "Users can delete their own canvas documents"
  on storage.objects for delete
  using (
    bucket_id = 'canvas-documents'
    and (select auth.uid())::text = (storage.foldername(name))[1]
  );
