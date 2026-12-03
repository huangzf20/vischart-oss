-- Serve unguessable user asset paths without expiring signed URLs.
-- Upload/update/delete/list permissions remain governed by storage.objects RLS.
-- Author: Mike

do $$
begin
  update storage.buckets
  set public = true
  where id = 'user-assets';

  if not found then
    raise exception 'Storage bucket user-assets does not exist';
  end if;
end
$$;
