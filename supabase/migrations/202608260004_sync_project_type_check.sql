-- Keep projects.type / layout_templates.project_type aligned with PROJECT_TYPES.
-- Safe to run after the original poster|deck check or later partial expansions.
-- Author: Mike

alter table public.projects
  drop constraint if exists projects_type_check;

update public.projects
set type = 'presentation'
where type = 'deck';

alter table public.projects
  add constraint projects_type_check
  check (
    type in (
      'poster',
      'presentation',
      'print',
      'instagram',
      'x',
      'tiktok',
      'facebook',
      'youtube',
      'others'
    )
  );

alter table public.layout_templates
  drop constraint if exists layout_templates_project_type_check;

update public.layout_templates
set project_type = 'presentation'
where project_type = 'deck';

alter table public.layout_templates
  add constraint layout_templates_project_type_check
  check (
    project_type in (
      'poster',
      'presentation',
      'print',
      'instagram',
      'x',
      'tiktok',
      'facebook',
      'youtube',
      'others'
    )
  );
