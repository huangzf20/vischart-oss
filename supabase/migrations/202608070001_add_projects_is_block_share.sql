-- Admin flag: hide project from template plaza listing.
-- Author: Mike

alter table public.projects
  add column if not exists is_block_share boolean not null default false;
