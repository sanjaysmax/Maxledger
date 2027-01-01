-- MaxLedger: stop new accounts after 100. People who already have an account
-- can still sign in. The app rewords the refusal (services/cloud/signupLimit.ts).
--
-- Check first (read only). If a sign-up limit is already listed, do not run this:
--   select tgname, pg_get_functiondef(tgfoid) from pg_trigger
--   where tgrelid = 'auth.users'::regclass and not tgisinternal;
--
-- Run once in Supabase > SQL Editor. Safe to run twice. Deletes nothing.
--
-- To undo:
--   drop trigger if exists users_signup_limit on auth.users;
--   drop function if exists public.limit_signups();

create or replace function public.limit_signups()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- One sign-up at a time, so two at once cannot both take the last place.
  perform pg_advisory_xact_lock(hashtext('maxledger_signup_limit'));

  if (select count(*) from auth.users) >= 100 then
    raise exception 'MaxLedger account limit reached';
  end if;

  return new;
end;
$$;

drop trigger if exists users_signup_limit on auth.users;
create trigger users_signup_limit
  before insert on auth.users
  for each row execute function public.limit_signups();

revoke all on function public.limit_signups() from public, anon, authenticated;
