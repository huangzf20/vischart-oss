-- Add slide/page count denormalized on projects for list views.
-- Author: Mike

alter table public.projects
  add column if not exists page_count integer not null default 1;

alter table public.projects
  drop constraint if exists projects_page_count_positive;

alter table public.projects
  add constraint projects_page_count_positive check (page_count >= 1);
