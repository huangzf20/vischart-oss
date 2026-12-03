-- Authentication identities stay in Supabase Auth's auth.users/auth.identities.
-- These tables only hold application-owned user data and preferences.
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null,
  display_name text,
  avatar_url text,
  provider text not null check (provider in ('google', 'apple')),
  last_sign_in_at timestamptz,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create unique index if not exists profiles_email_lowercase_key on public.profiles (lower(email));

create table if not exists public.user_preferences (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  locale text not null default 'en',
  timezone text,
  theme text not null default 'system' check (theme in ('system', 'light', 'dark')),
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

alter table public.profiles enable row level security;
alter table public.user_preferences enable row level security;

create policy "Users can view their own profile"
  on public.profiles for select using ((select auth.uid()) = id);

create policy "Users can view their own preferences"
  on public.user_preferences for select using ((select auth.uid()) = user_id);
create policy "Users can create their own preferences"
  on public.user_preferences for insert with check ((select auth.uid()) = user_id);
create policy "Users can update their own preferences"
  on public.user_preferences for update
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.updated_at = timezone('utc', now());
  return new;
end;
$$;

create or replace function public.sync_profile_from_auth_user()
returns trigger
language plpgsql
security definer set search_path = public
as $$
declare
  oauth_provider text;
begin
  oauth_provider := new.raw_app_meta_data ->> 'provider';
  if oauth_provider not in ('google', 'apple') then
    raise exception 'Only Google and Apple sign-in are supported';
  end if;

  if new.email is null then
    raise exception 'An email address is required to create a VisChart account';
  end if;

  insert into public.profiles (
    id, email, display_name, avatar_url, provider, last_sign_in_at
  ) values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name'),
    coalesce(new.raw_user_meta_data ->> 'avatar_url', new.raw_user_meta_data ->> 'picture'),
    oauth_provider,
    new.last_sign_in_at
  )
  on conflict (id) do update set
    email = excluded.email,
    avatar_url = coalesce(excluded.avatar_url, public.profiles.avatar_url),
    provider = excluded.provider,
    last_sign_in_at = excluded.last_sign_in_at,
    updated_at = timezone('utc', now());

  insert into public.user_preferences (user_id)
  values (new.id)
  on conflict (user_id) do nothing;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created_or_updated on auth.users;
create trigger on_auth_user_created_or_updated
  after insert or update of email, raw_user_meta_data, raw_app_meta_data, last_sign_in_at on auth.users
  for each row execute procedure public.sync_profile_from_auth_user();

drop trigger if exists set_profiles_updated_at on public.profiles;
create trigger set_profiles_updated_at before update on public.profiles
  for each row execute procedure public.set_updated_at();

drop trigger if exists set_user_preferences_updated_at on public.user_preferences;
create trigger set_user_preferences_updated_at before update on public.user_preferences
  for each row execute procedure public.set_updated_at();
