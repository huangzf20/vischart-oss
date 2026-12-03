-- Personal brand kits and uploaded brand fonts.
-- Author: Mike

create table if not exists public.brands (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  name text not null check (char_length(trim(name)) between 1 and 120),
  guidelines jsonb not null default '{}'::jsonb,
  brand_colors jsonb not null default '[]'::jsonb,
  chart_extension_colors jsonb not null default '[]'::jsonb,
  text_color text,
  shape_color text,
  default_font_id uuid,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create table if not exists public.brand_fonts (
  id uuid primary key default gen_random_uuid(),
  brand_id uuid not null references public.brands(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  family text not null,
  value text not null,
  source text not null check (source in ('system', 'google', 'upload')),
  faces jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default timezone('utc', now()),
  unique (brand_id, family)
);

alter table public.brands
  add constraint brands_default_font_id_fkey
  foreign key (default_font_id)
  references public.brand_fonts(id)
  on delete set null;

create index if not exists brands_user_id_updated_at_idx
  on public.brands (user_id, updated_at desc);

create index if not exists brand_fonts_brand_id_idx
  on public.brand_fonts (brand_id);

create index if not exists brand_fonts_user_id_idx
  on public.brand_fonts (user_id);

alter table public.brands enable row level security;
alter table public.brand_fonts enable row level security;

create policy "Users can view their own brands"
  on public.brands for select using ((select auth.uid()) = user_id);
create policy "Users can create their own brands"
  on public.brands for insert with check ((select auth.uid()) = user_id);
create policy "Users can update their own brands"
  on public.brands for update
  using ((select auth.uid()) = user_id)
  with check (
    (select auth.uid()) = user_id
    and (
      default_font_id is null
      or exists (
        select 1
        from public.brand_fonts
        where brand_fonts.id = brands.default_font_id
          and brand_fonts.brand_id = brands.id
          and brand_fonts.user_id = (select auth.uid())
      )
    )
  );
create policy "Users can delete their own brands"
  on public.brands for delete using ((select auth.uid()) = user_id);

create policy "Users can view their own brand fonts"
  on public.brand_fonts for select using ((select auth.uid()) = user_id);
create policy "Users can create their own brand fonts"
  on public.brand_fonts for insert
  with check (
    (select auth.uid()) = user_id
    and exists (
      select 1
      from public.brands
      where brands.id = brand_fonts.brand_id
        and brands.user_id = (select auth.uid())
    )
  );
create policy "Users can update their own brand fonts"
  on public.brand_fonts for update
  using ((select auth.uid()) = user_id)
  with check (
    (select auth.uid()) = user_id
    and exists (
      select 1
      from public.brands
      where brands.id = brand_fonts.brand_id
        and brands.user_id = (select auth.uid())
    )
  );
create policy "Users can delete their own brand fonts"
  on public.brand_fonts for delete using ((select auth.uid()) = user_id);

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'brand-fonts',
  'brand-fonts',
  true,
  5242880,
  array[
    'font/woff2',
    'font/woff',
    'font/ttf',
    'font/otf',
    'application/font-woff',
    'application/x-font-ttf',
    'application/vnd.ms-opentype'
  ]
)
on conflict (id) do nothing;

create policy "Users can read their own brand fonts"
  on storage.objects for select
  using (
    bucket_id = 'brand-fonts'
    and (select auth.uid())::text = (storage.foldername(name))[1]
  );

create policy "Users can upload their own brand fonts"
  on storage.objects for insert
  with check (
    bucket_id = 'brand-fonts'
    and (select auth.uid())::text = (storage.foldername(name))[1]
  );

create policy "Users can update their own brand fonts"
  on storage.objects for update
  using (
    bucket_id = 'brand-fonts'
    and (select auth.uid())::text = (storage.foldername(name))[1]
  )
  with check (
    bucket_id = 'brand-fonts'
    and (select auth.uid())::text = (storage.foldername(name))[1]
  );

create policy "Users can delete their own brand fonts"
  on storage.objects for delete
  using (
    bucket_id = 'brand-fonts'
    and (select auth.uid())::text = (storage.foldername(name))[1]
  );
