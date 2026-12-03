-- Distinguish uploaded vs AI-generated user assets.
-- Author: Mike

alter table public.user_assets
  add column if not exists source text not null default 'ai';

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'user_assets_source_check'
  ) then
    alter table public.user_assets
      add constraint user_assets_source_check
      check (source in ('upload', 'ai'));
  end if;
end $$;

create index if not exists user_assets_user_id_source_created_at_idx
  on public.user_assets (user_id, source, created_at desc);
