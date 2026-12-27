-- MaxLedger: limit how often a signed-in person can write to the cloud.
-- 0002 limits size, backup count and problem reports. Nothing limited how often
-- the ledger or backups could be written by someone calling the API directly.
-- Run once in Supabase > SQL Editor. Safe to run twice.
--
-- Limits, per account:
--   ledger saves     60 per minute and 2000 per day
--   backup uploads   20 per hour
--
-- To undo:
--   drop trigger if exists ledgers_rate_limit on public.ledgers;
--   drop trigger if exists ledger_backups_rate_limit on public.ledger_backups;
--   drop function if exists public.limit_ledger_writes();
--   drop function if exists public.limit_backup_writes();
--   drop function if exists public.hit_rate_limit(uuid, text, int, interval, text);
--   drop table if exists public.rate_limits;

-- One counter per person per action. Only the functions below touch it.
create table if not exists public.rate_limits (
  user_id uuid not null references auth.users (id) on delete cascade,
  action text not null,
  window_start timestamptz not null default now(),
  hits int not null default 1,
  primary key (user_id, action)
);

alter table public.rate_limits enable row level security;
revoke all on table public.rate_limits from public, anon, authenticated;

-- Counts one write and refuses it when the window is full. A refused write is
-- rolled back together with its count, so retrying does not extend the wait.
create or replace function public.hit_rate_limit(
  p_user uuid,
  p_action text,
  p_max int,
  p_window interval,
  p_message text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  used int;
begin
  insert into public.rate_limits as r (user_id, action)
  values (p_user, p_action)
  on conflict (user_id, action) do update set
    hits = case when r.window_start <= now() - p_window then 1 else r.hits + 1 end,
    window_start = case when r.window_start <= now() - p_window then now() else r.window_start end
  returning r.hits into used;

  if used > p_max then
    raise exception '%', p_message using errcode = '54000';
  end if;
end;
$$;

-- auth.uid() is empty in the dashboard and for the service role: not limited.
create or replace function public.limit_ledger_writes()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is not null then
    perform public.hit_rate_limit(auth.uid(), 'ledger_minute', 60, interval '1 minute',
      'Too many saves. Try again in a minute.');
    perform public.hit_rate_limit(auth.uid(), 'ledger_day', 2000, interval '1 day',
      'Daily cloud save limit reached. Try again tomorrow.');
  end if;
  return new;
end;
$$;

create or replace function public.limit_backup_writes()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is not null then
    perform public.hit_rate_limit(auth.uid(), 'backup_hour', 20, interval '1 hour',
      'Too many backups in the last hour. Please try again later.');
  end if;
  return new;
end;
$$;

drop trigger if exists ledgers_rate_limit on public.ledgers;
create trigger ledgers_rate_limit
  before insert or update of data on public.ledgers
  for each row execute function public.limit_ledger_writes();

drop trigger if exists ledger_backups_rate_limit on public.ledger_backups;
create trigger ledger_backups_rate_limit
  before insert on public.ledger_backups
  for each row execute function public.limit_backup_writes();

revoke all on function public.hit_rate_limit(uuid, text, int, interval, text) from public, anon, authenticated;
revoke all on function public.limit_ledger_writes() from public, anon, authenticated;
revoke all on function public.limit_backup_writes() from public, anon, authenticated;
