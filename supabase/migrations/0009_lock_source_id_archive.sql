-- MaxLedger: lock the leftover archive table ledger_backups_source_id_archive.
-- It holds the old source_id values saved when 0003 dropped that column.
-- The app never uses it. Row level security was on, but anon and authenticated
-- still had TRUNCATE, which ignores row level security. This removes their access.
-- The data is kept. Only the database owner and service role can touch it.
-- Safe to run twice, and safe if the table does not exist (fresh setups).

do $$
begin
  if to_regclass('public.ledger_backups_source_id_archive') is not null then
    revoke all on table public.ledger_backups_source_id_archive
      from public, anon, authenticated;
  end if;
end;
$$;
