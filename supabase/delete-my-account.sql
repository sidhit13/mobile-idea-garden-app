-- Lets a signed-in person delete their own account and saved garden from inside the app
-- (Apple requires this for apps that create accounts). Run once in Supabase's SQL Editor.
--
-- "security definer" runs it with the database owner's rights, which apps don't have, so it can remove
-- the sign-in record. auth.uid() is the caller's own account id, so it can only ever delete the caller.
create or replace function public.delete_my_account()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'Not signed in';
  end if;
  delete from public.journals where user_id = auth.uid();
  delete from auth.users where id = auth.uid();
end;
$$;

-- Only signed-in people can call it; signed-out visitors can't.
revoke execute on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;
