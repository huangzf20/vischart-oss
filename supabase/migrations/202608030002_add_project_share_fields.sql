-- Project share link + template plaza flag.
-- Author: Mike

alter table public.projects
  add column if not exists share_token text,
  add column if not exists share_expires_at timestamptz,
  add column if not exists shared_to_plaza boolean not null default false,
  add column if not exists shared_to_plaza_at timestamptz;

create unique index if not exists projects_share_token_uidx
  on public.projects (share_token)
  where share_token is not null;
