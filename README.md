# MaxLedger

A personal finance app for Android (and the web): income and expenses, pending
payments, budgets, and **cash distribution** for sharing event money with a
team. Works offline, syncs to your own cloud account, and can lock with a PIN
or fingerprint.

Built with React 19, TypeScript, Vite, Capacitor (Android), Supabase and Firebase (Google sign-in picker and crash reports).

## Features

- **Ledger:** income and expense entries, categories, UPI accounts, filters and
  analytics.
- **Pending payments:** track what customers still owe, record part payments and
  print receipts.
- **Budgets:** a monthly limit per category.
- **Cash distribution:** events with team allocations, payments, receipts,
  categories, filters, print and export by category or team member.
- **Backups:** backup files and automatic cloud backups, with a preview before
  any restore and an undo for deletes.
- **Reports:** CSV, Excel and PDF exports.
- **Security:** PIN and fingerprint app lock.

## Getting started

Requires Node 22 or newer.

```bash
npm ci          # install exactly what the lockfile says
npm run dev     # run in the browser at http://localhost:5173
npm run build   # type check and build into dist/
```

Android builds run in GitHub Actions (`android-apk-release.yml`).

## Developer checks

| Command                     | What it does                                                     |
| --------------------------- | ---------------------------------------------------------------- |
| `npm run check`             | Type check, lint, format check and tests in one go.              |
| `npm test`                  | Run the unit tests.                                              |
| `npm run test:coverage`     | Tests plus coverage. **Fails if a file drops below its target.** |
| `npm run lint` / `lint:fix` | ESLint, with or without automatic fixes.                         |
| `npm run format`            | Prettier rewrites files to the project style.                    |

A pre-commit hook (husky + lint-staged) lints and formats the files you commit.

## Test coverage targets

Targets are set per file in `vite.config.ts` and checked by CI on every push.

| Area                                                      | Lines | Branches |
| --------------------------------------------------------- | ----- | -------- |
| `money.ts` (exact money maths)                            | 95%   | 85%      |
| `ledgerFormat.ts`, `totals.ts` (saved format, totals)     | 90%   | 75%      |
| `eventCategories.ts` (cash distribution)                  | 85%   | 70%      |
| `dataMerge.ts`, `restore.ts` (sync merge, backup restore) | 80%   | 65%      |

Code that handles money, saved data or backups is held to the highest bar,
because a bug there changes people's figures. Screens, Firebase calls and PDF
drawing need a device or a browser, so they are checked by hand and have no
target. When you add a pure function, add a test and, if it matters to the
numbers, a target.

## How your data is stored

- **Money:** inside the app amounts are rupees and all arithmetic goes through
  `src/services/money.ts`, which works in whole paise so nothing drifts. When
  saved (on the phone, in the cloud and in backup files) amounts are stored as
  whole paise with a `dataVersion: 2` marker (`src/services/ledgerFormat.ts`).
  Older rupee data is read as it is and converted once.
- **Sync:** every record has an `id` and `updatedAt`. Devices merge by newest
  edit, and deletes are remembered so they are not brought back.
- **Cloud locations:** Supabase tables in the `public` schema. The live ledger is
  one row per person in `ledgers` (a `jsonb` `data` column and a `version`
  number used to stop two phones overwriting each other). Cloud backups are in
  `ledger_backups`, and problem reports are in `feedback`. Row-level security is
  on for all three, so each person can only read and write their own rows. The
  database function `delete_my_account()` removes a person's rows and sign-in
  account. Money in these rows is whole paise (`dataVersion: 2`).
- **Cloud size limit:** the ledger is stored in Supabase as one jsonb value.
  Larger ledgers are compressed (gzip, then base64) before saving, and the app
  stops syncing at 20 MB on the compressed size. Ledgers under about 60 KB stay
  plain JSON. If the app warns you are close to the limit, export a backup and
  remove old entries. The database also enforces this: it refuses a ledger or
  backup over about 25 MB, keeps only the newest 5 backups of each kind per
  person, and allows at most 20 problem reports per person per day. These rules
  are in `supabase/migrations/0002_write_limits.sql`. Run that file once in
  Supabase > SQL Editor.
- **Unused column:** `supabase/migrations/0003_drop_unused_source_id.sql` drops
  `ledger_backups.source_id`, which nothing in the app reads or writes. Run it
  once in Supabase > SQL Editor after reading the check at the top of the file.

## Supabase setup

1. Create a Supabase project.
2. In Supabase > SQL Editor, run the files in `supabase/migrations/` in order:
   `0001_maxledger_init.sql`, then `0002_write_limits.sql`, then
   `0003_drop_unused_source_id.sql`.
3. In Authentication > Providers, turn on Google. In Authentication > URL
   Configuration, add the web address the app runs on to the allowed redirect
   URLs. The web app signs in with `redirectTo: window.location.origin`.
4. Put the project URL and publishable key in `src/services/supabaseConfig.ts`. Both
   are public by design. Never use a service-role key in this app.

## Firebase setup

Firebase is used only for the native Google account picker and Crashlytics.
Cloud data lives in Supabase. Restrict the Android API key in Google Cloud to
this app's package name and SHA-1, and add the signing SHA-1 of every build you
install, including the Play app signing SHA-1 if you publish on Google Play.

## Project layout

```
src/
  App.tsx            app shell and tabs
  components/        screens and widgets
  services/          data, sync, backup, export and money logic (unit tested)
  styles/            CSS
  types.ts           data types
```

## Android signing

Release APKs are signed with one permanent key so updates install over older
builds. The key lives in two repository secrets:

- `ANDROID_DEBUG_KEYSTORE_BASE64`: the key file as base64 text.
- `ANDROID_KEYSTORE_PASSWORD`: its password.

Both must be set. If either is missing or wrong, the build stops. There is no
fallback password. Run **Diagnose signing key** to see why, without printing
any secret.

Keep a private copy of both values (for example in a password manager). If they
are lost, a new key has a new fingerprint: add its SHA-1 in Firebase, and
uninstall the old app once before installing an APK signed with the new key.

To make a new key, create it on a computer, then paste the two values into the
secrets above. The alias must be `androiddebugkey`:

```
keytool -genkeypair -keystore release.keystore -alias androiddebugkey \
  -keyalg RSA -keysize 2048 -validity 36500
base64 -w0 release.keystore
```

Run **Build MaxLedger Android Release APK** whenever you want a new APK.

This key is an Android debug-style key. It suits sideloading. Before any Play Store
release, create a separate upload key and keep it out of the repository.

## License

[MIT](LICENSE) © 2026 Sanjay S
