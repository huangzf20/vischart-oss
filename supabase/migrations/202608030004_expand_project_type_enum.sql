-- Expand projects.type / layout_templates.project_type to artboard preset groups + others.
-- Migrates legacy deck → presentation.
-- Author: Mike

do $$
declare
  constraint_name text;
begin
  select c.conname into constraint_name
  from pg_constraint c
  join pg_class t on t.oid = c.conrelid
  join pg_namespace n on n.oid = t.relnamespace
  where n.nspname = 'public'
    and t.relname = 'projects'
    and c.contype = 'c'
    and pg_get_constraintdef(c.oid) ilike '%type%poster%deck%';
  if constraint_name is not null then
    execute format('alter table public.projects drop constraint %I', constraint_name);
  end if;
end $$;

update public.projects
set type = 'presentation'
where type = 'deck';

alter table public.projects
  drop constraint if exists projects_type_check;

alter table public.projects
  add constraint projects_type_check
  check (
    type in (
      'poster',
      'presentation',
      'print',
      'instagram',
      'tiktok',
      'facebook',
      'youtube',
      'others'
    )
  );

do $$
declare
  constraint_name text;
begin
  select c.conname into constraint_name
  from pg_constraint c
  join pg_class t on t.oid = c.conrelid
  join pg_namespace n on n.oid = t.relnamespace
  where n.nspname = 'public'
    and t.relname = 'layout_templates'
    and c.contype = 'c'
    and pg_get_constraintdef(c.oid) ilike '%project_type%poster%deck%';
  if constraint_name is not null then
    execute format(
      'alter table public.layout_templates drop constraint %I',
      constraint_name
    );
  end if;
end $$;

update public.layout_templates
set project_type = 'presentation'
where project_type = 'deck';

-- Best-effort remap seed families still tagged poster after deck→presentation.
update public.layout_templates
set project_type = 'print'
where project_type = 'poster' and id like 'print-%';

update public.layout_templates
set project_type = 'instagram'
where project_type = 'poster' and id like 'ig-%';

update public.layout_templates
set project_type = 'tiktok'
where project_type = 'poster' and id like 'tiktok-%';

update public.layout_templates
set project_type = 'facebook'
where project_type = 'poster' and id like 'fb-%';

update public.layout_templates
set project_type = 'youtube'
where project_type = 'poster' and id like 'yt-%';

alter table public.layout_templates
  drop constraint if exists layout_templates_project_type_check;

alter table public.layout_templates
  add constraint layout_templates_project_type_check
  check (
    project_type in (
      'poster',
      'presentation',
      'print',
      'instagram',
      'tiktok',
      'facebook',
      'youtube',
      'others'
    )
  );
