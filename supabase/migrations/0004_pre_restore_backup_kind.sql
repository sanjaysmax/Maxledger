-- MAX-AUDIT-013: a copy taken just before a restore gets its own kind, so
-- repeated restores cannot push the person's manual backups out of the
-- newest-5 limit. The trim trigger from 0002 already counts each kind
-- separately, so it needs no change.
--
-- Run once in Supabase > SQL Editor. Run it BEFORE using the new app version;
-- until then the app saves the pre-restore copy as a manual backup instead.

alter table public.ledger_backups
  drop constraint if exists ledger_backups_kind_check;

alter table public.ledger_backups
  add constraint ledger_backups_kind_check
  check (kind in ('manual', 'automatic', 'pre_restore'));
