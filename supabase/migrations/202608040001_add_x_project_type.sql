-- Add X (Twitter) artboard preset group to project type checks.
-- Author: Mike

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
      'x',
      'tiktok',
      'facebook',
      'youtube',
      'others'
    )
  );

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
      'x',
      'tiktok',
      'facebook',
      'youtube',
      'others'
    )
  );
