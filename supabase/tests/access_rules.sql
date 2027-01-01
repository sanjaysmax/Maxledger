-- Integration test: who can read and write what, after all migrations.
-- Any failed check stops psql with a non-zero exit code.
\set ON_ERROR_STOP 1

-- Fails unless the statement is refused for the expected reason.
create function public.must_fail(sql text, expected text) returns void
language plpgsql as $$
begin
  begin
    execute sql;
  exception when others then
    if sqlstate = expected then return; end if;
    raise exception 'Wrong error (%: %) for: %', sqlstate, sqlerrm, sql;
  end;
  raise exception 'Should have been refused: %', sql;
end $$;

create function public.must_equal(got bigint, want bigint, label text) returns void
language plpgsql as $$
begin
  if got is distinct from want then
    raise exception '%: expected %, got %', label, want, got;
  end if;
end $$;

insert into auth.users values
  ('00000000-0000-0000-0000-00000000000a'),
  ('00000000-0000-0000-0000-00000000000b');
insert into ledgers (user_id, data)
  values ('00000000-0000-0000-0000-00000000000b', '{"owner":"b"}');
insert into ledger_backups (user_id, data, kind)
  values ('00000000-0000-0000-0000-00000000000b', '{}', 'manual');

-- Signed in as A.
set role authenticated;
set test.uid = '00000000-0000-0000-0000-00000000000a';

select must_equal((select count(*) from ledgers), 0, 'A sees B ledger');
select must_equal((select count(*) from ledger_backups), 0, 'A sees B backups');

update ledgers set data = '{}'
  where user_id = '00000000-0000-0000-0000-00000000000b';
delete from ledgers where user_id = '00000000-0000-0000-0000-00000000000b';
delete from ledger_backups where user_id = '00000000-0000-0000-0000-00000000000b';

select must_fail($$insert into ledger_backups (user_id, data, kind)
  values ('00000000-0000-0000-0000-00000000000b', '{}', 'manual')$$, '42501');

insert into ledgers (user_id, data)
  values ('00000000-0000-0000-0000-00000000000a', '{}');
select must_fail($$update ledgers
  set user_id = '00000000-0000-0000-0000-00000000000b'$$, '42501');

select must_fail('select * from rate_limits', '42501');
select must_fail('select * from welcome_emails', '42501');
select must_fail('select * from feedback', '42501');
select must_fail('select welcome_email_config()', '42501');
select must_fail('truncate ledgers', '42501');

-- Each statement is its own transaction, as each app request is.
insert into ledger_backups (data, kind) values ('{}', 'manual');
insert into ledger_backups (data, kind) values ('{}', 'manual');
insert into ledger_backups (data, kind) values ('{}', 'manual');
insert into ledger_backups (data, kind) values ('{}', 'manual');
insert into ledger_backups (data, kind) values ('{}', 'manual');
insert into ledger_backups (data, kind) values ('{}', 'manual');
select must_equal((select count(*) from ledger_backups), 5, 'backups kept');

-- Rate limit: 20 backup uploads an hour. Six are used above.
do $$ begin
  for i in 1..14 loop
    insert into ledger_backups (data, kind) values ('{}', 'manual');
  end loop;
end $$;
select must_fail($$insert into ledger_backups (data, kind)
  values ('{}', 'manual')$$, '54000');

-- Signed out.
reset role;
set role anon;
set test.uid = '';
select must_fail('select * from ledgers', '42501');
select must_fail('select * from ledger_backups', '42501');
select must_fail('select delete_my_account()', '42501');

-- B's records are exactly as they were.
reset role;
select must_equal((select count(*) from ledgers
  where user_id = '00000000-0000-0000-0000-00000000000b'
    and data = '{"owner":"b"}'), 1, 'B ledger unchanged');
select must_equal((select count(*) from ledger_backups
  where user_id = '00000000-0000-0000-0000-00000000000b'), 1, 'B backup kept');

-- Sign-up limit: 100 accounts, and a deleted account frees its place.
insert into auth.users (id)
  select gen_random_uuid() from generate_series(1, 100 - (select count(*) from auth.users));
select must_fail('insert into auth.users (id) values (gen_random_uuid())', 'P0001');
delete from auth.users where id = (select id from auth.users
  where id not in ('00000000-0000-0000-0000-00000000000b') limit 1);
insert into auth.users (id) values (gen_random_uuid());
select must_equal((select count(*) from auth.users), 100, 'account limit');

\echo Access rules: all checks passed
