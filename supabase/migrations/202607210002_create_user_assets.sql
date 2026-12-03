-- User AI-generated image assets (private Storage + metadata for later reuse).
-- Author: Mike

create table if not exists public.user_assets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  project_id uuid references public.projects(id) on delete set null,
  job_id uuid references public.generation_jobs(id) on delete set null,
  bucket text not null default 'user-assets',
  storage_path text not null unique,
  media_type text not null,
  kind text not null check (kind in ('background', 'hero', 'other')),
  prompt text,
  byte_size integer,
  created_at timestamptz not null default timezone('utc', now())
);

create index if not exists user_assets_user_id_created_at_idx
  on public.user_assets (user_id, created_at desc);

create index if not exists user_assets_project_id_idx
  on public.user_assets (project_id);

alter table public.user_assets enable row level security;

create policy "Users can view their own assets"
  on public.user_assets for select using ((select auth.uid()) = user_id);
create policy "Users can create their own assets"
  on public.user_assets for insert with check ((select auth.uid()) = user_id);
create policy "Users can update their own assets"
  on public.user_assets for update
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
create policy "Users can delete their own assets"
  on public.user_assets for delete using ((select auth.uid()) = user_id);

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'user-assets',
  'user-assets',
  false,
  20971520,
  array['image/png', 'image/jpeg', 'image/webp', 'image/svg+xml']
)
on conflict (id) do nothing;

create policy "Users can read their own user assets"
  on storage.objects for select
  using (
    bucket_id = 'user-assets'
    and (select auth.uid())::text = (storage.foldername(name))[1]
  );

create policy "Users can upload their own user assets"
  on storage.objects for insert
  with check (
    bucket_id = 'user-assets'
    and (select auth.uid())::text = (storage.foldername(name))[1]
  );

create policy "Users can update their own user assets"
  on storage.objects for update
  using (
    bucket_id = 'user-assets'
    and (select auth.uid())::text = (storage.foldername(name))[1]
  )
  with check (
    bucket_id = 'user-assets'
    and (select auth.uid())::text = (storage.foldername(name))[1]
  );

create policy "Users can delete their own user assets"
  on storage.objects for delete
  using (
    bucket_id = 'user-assets'
    and (select auth.uid())::text = (storage.foldername(name))[1]
  );
