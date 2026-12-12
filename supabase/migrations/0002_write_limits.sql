-- MaxLedger: server-side limits on what a signed-in user can write.
-- Before this, the 20 MB size cap and the "keep 5 backups" rule were only checked
-- in the app, so someone calling the API directly could skip them.
-- Run once in Supabase > SQL Editor (or apply as a migration). Safe to run twice.

-- 1. Size cap on ledgers and backups --------------------------------------------
-- The app caps the stored value at 20,000,000 bytes using JSON.stringify.
-- Postgres prints jsonb with a few extra spaces, so the server cap is a little
-- higher (25,000,000) to avoid refusing data the app accepts.
create or replace function public.check_data_size()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if octet_length(new.data::text) > 25000000 then
    raise exception 'Ledger data is too large (limit about 25 MB).'
      using errcode = '54000';
  end if;
  return new;
end;
$$;

drop trigger if exists ledgers_size_check on public.ledgers;
create trigger ledgers_size_check
  before insert or update of data on public.ledgers
  for each row execute function public.check_data_size();

drop trigger if exists ledger_backups_size_check on public.ledger_backups;
create trigger ledger_backups_size_check
  before insert on public.ledger_backups
  for each row execute function public.check_data_size();

-- 2. Keep only the newest 5 backups of each kind per person ----------------------
-- Same rule the app applies. Now the database enforces it too, so extra rows
-- inserted directly are removed straight away.
create or replace function public.trim_backups_after_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.ledger_backups
  where id <> new.id
    and id in (
    select id
    from public.ledger_backups
    where user_id = new.user_id and kind = new.kind
    order by created_at desc, id desc
    offset 5
  );
  return null;
end;
$$;

drop trigger if exists ledger_backups_trim on public.ledger_backups;
create trigger ledger_backups_trim
  after insert on public.ledger_backups
  for each row execute function public.trim_backups_after_insert();

-- 3. Problem reports: real email, length limit, and a daily limit ---------------
-- The email is taken from the signed-in account, not from what the app sends.
-- At most 20 reports per person in any 24 hours (the app allows 1 per 30 seconds).
create or replace function public.prepare_feedback()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  new.email := coalesce(auth.jwt() ->> 'email', '');

  if (
    select count(*)
    from public.feedback
    where user_id = new.user_id
      and created_at > now() - interval '24 hours'
  ) >= 20 then
    raise exception 'Too many reports today. Please try again tomorrow.'
      using errcode = '54000';
  end if;

  return new;
end;
$$;

drop trigger if exists feedback_prepare on public.feedback;
create trigger feedback_prepare
  before insert on public.feedback
  for each row execute function public.prepare_feedback();

-- NOT VALID: old rows are not rechecked, new rows must pass.
do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'feedback_email_length'
  ) then
    alter table public.feedback
      add constraint feedback_email_length
      check (char_length(email) <= 254) not valid;
  end if;
end;
$$;

revoke all on function public.check_data_size() from public, anon, authenticated;
revoke all on function public.trim_backups_after_insert() from public, anon, authenticated;
revoke all on function public.prepare_feedback() from public, anon, authenticated;
