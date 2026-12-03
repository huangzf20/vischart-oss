-- App-facing display name is owned by profiles.display_name (not auth.users metadata).
-- Expose a narrow RPC so clients cannot update credits / email / provider via RLS.
-- Author: Mike

create or replace function public.update_own_display_name(next_name text)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  cleaned text;
  updated_name text;
begin
  if auth.uid() is null then
    raise exception 'Sign in required';
  end if;

  cleaned := nullif(btrim(next_name), '');
  if cleaned is null then
    raise exception 'Display name cannot be empty';
  end if;
  if char_length(cleaned) > 64 then
    raise exception 'Display name is too long';
  end if;

  update public.profiles
  set display_name = cleaned
  where id = auth.uid()
  returning display_name into updated_name;

  if updated_name is null then
    raise exception 'Profile not found';
  end if;

  return updated_name;
end;
$$;

revoke all on function public.update_own_display_name(text) from public;
grant execute on function public.update_own_display_name(text) to authenticated;
