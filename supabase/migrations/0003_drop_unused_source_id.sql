-- MaxLedger: drop the unused column ledger_backups.source_id.
-- Nothing in the app reads or writes it. It came from the first schema, together
-- with a unique (user_id, source_id) rule that no code relies on. Dropping the
-- column also drops that rule. This cannot be undone, so run the check first.
-- Run once in Supabase > SQL Editor. Safe to run twice.

-- Check first: how many backups carry a value in this column?
-- If the answer is 0, nothing is lost. If it is above 0, the app never used
-- those values (they can only have come from the first schema or a hand-run
-- import), but keep a copy of them, or skip this file, if you want to keep them.
--
--   select count(*) from public.ledger_backups where source_id is not null;

alter table public.ledger_backups
  drop column if exists source_id;
