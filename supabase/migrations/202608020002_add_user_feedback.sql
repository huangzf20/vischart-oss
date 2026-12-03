-- User feedback submissions + private attachment storage.
-- Author: Mike

create table if not exists public.user_feedback (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  email text not null,
  content text not null,
  attachment_bucket text,
  attachment_path text,
  attachment_media_type text,
  attachment_byte_size integer,
  attachment_filename text,
  created_at timestamptz not null default timezone('utc', now())
);

create index if not exists user_feedback_user_created_idx
  on public.user_feedback (user_id, created_at desc);

alter table public.user_feedback enable row level security;

drop policy if exists "Users can view their own feedback" on public.user_feedback;
create policy "Users can view their own feedback"
  on public.user_feedback for select using ((select auth.uid()) = user_id);

-- Inserts happen via the service-role API so the daily limit cannot be bypassed.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'feedback-attachments',
  'feedback-attachments',
  false,
  10485760,
  null
)
on conflict (id) do nothing;
