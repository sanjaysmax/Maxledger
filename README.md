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

Android builds run in GitHub Actions (`android-apk.yml`).

## Developer checks

| Command                     | What it does                                                           |
| --------------------------- | ---------------------------------------------------------------------- |
| `npm run check`             | Type check, lint, format check and tests in one go.                    |
| `npm test`                  | Run the unit tests.                                                    |
| `npm run test:coverage`     | Tests plus coverage. **Fails if a file drops below its target.**       |
| `npm run lint` / `lint:fix` | ESLint, with or without automatic fixes.                               |
| `npm run format`            | Prettier rewrites files to the project style.                          |

A pre-commit hook (husky + lint-staged) lints and formats the files you commit.

## Test coverage targets

Targets are set per file in `vite.config.ts` and checked by CI on every push.

| Area                                                       | Lines | Branches |
| ---------------------------------------------------------- | ----- | -------- |
| `money.ts` (exact money maths)                             | 95%   | 85%      |
| `ledgerFormat.ts`, `totals.ts` (saved format, totals)      | 90%   | 75%      |
| `eventCategories.ts` (cash distribution)                  | 85%   | 70%      |
| `dataMerge.ts`, `restore.ts` (sync merge, backup restore)  | 80%   | 65%      |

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
- **Cloud locations:** the live ledger is `users/{uid}/ledger/main` and cloud
  backups are in `users/{uid}/ledgerBackups`. The older `users/{uid}` document
  and `users/{uid}/backups` hold the old rupee copy, so phones on an older
  version never read paise as rupees.
- **Cloud size limit:** the ledger is stored in Supabase as one jsonb value.
  Larger ledgers are compressed (gzip, then base64) before saving, and the app
  stops syncing at 20 MB on the compressed size. Ledgers under about 60 KB stay
  plain JSON. If the app warns you are close to the limit, export a backup and
  remove old entries. The database also enforces this: it refuses a ledger or
  backup over about 25 MB, keeps only the newest 5 backups of each kind per
  person, and allows at most 20 problem reports per person per day. These rules
  are in `supabase/migrations/0002_write_limits.sql`. Run that file once in
  Supabase > SQL Editor.

## Firebase setup

Firebase is used only for the native Google account picker and Crashlytics.
Cloud data lives in Supabase. See `SECURITY-KEYS-AND-APP-CHECK.md` for key
restrictions.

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
builds. The key is stored as the repository secret `ANDROID_DEBUG_KEYSTORE_BASE64`.

1. Make the repository private, then run **Create permanent signing key (no token)**
   once from the Actions tab.
2. Copy the key text from the run summary into the secret above.
3. Add the printed SHA-1 in Firebase, under your Android app's fingerprints.
4. The run deletes itself about 15 minutes after it finishes (workflow
   "Auto-delete signing key runs"), so copy the key text before then. You can also
   delete it by hand sooner.
5. Run **Build MaxLedger Android Release APK** whenever you want a new APK.

This key is an Android debug-style key. It suits sideloading. Before any Play Store
release, create a separate upload key and keep it out of the repository.
