-- Layout templates for AI compose page generation.
-- Author: Mike

create table if not exists public.layout_templates (
  id text primary key,
  version integer not null default 1,
  name text not null,
  project_type text not null check (project_type in ('poster', 'deck')),
  artboard_width integer not null check (artboard_width > 0),
  artboard_height integer not null check (artboard_height > 0),
  aspect_ratio double precision not null check (aspect_ratio > 0),
  chart_count integer not null check (chart_count >= 0),
  scalar_count integer not null check (scalar_count >= 0),
  tags text[],
  document jsonb not null,
  enabled boolean not null default true,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index if not exists layout_templates_match_idx
  on public.layout_templates (project_type, enabled, chart_count);

alter table public.layout_templates enable row level security;

-- Deliberately no policies: the anon key cannot reach this table. The generation
-- pipeline and the read endpoint use the service role; admin writes go through
-- the seed script or the Supabase dashboard.
