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

Android builds run in GitHub Actions. See "Releasing an Android build" below.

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

Targets are set in `vite.config.ts` and checked by CI on every push. Important
services files have their own:

| Area                                                            | Lines | Branches |
| --------------------------------------------------------------- | ----- | -------- |
| `money.ts` (exact money maths)                                  | 95%   | 85%      |
| `ledgerFormat.ts`, `totals.ts` (saved format, totals)           | 90%   | 75%      |
| `eventCategories.ts` (cash distribution)                        | 85%   | 70%      |
| `dataMerge.ts`, `recordMerge.ts`, `restore.ts` (merge, restore) | 80%   | 65%      |

Code that handles money, saved data or backups is held to the highest bar,
because a bug there changes people's figures. Screens, Firebase calls and PDF
drawing need a device or a browser, so they are also checked by hand.

Hooks and screens have a floor for the folder as a whole, set just under today's
figure so coverage cannot quietly fall:

| Folder           | Lines | Branches |
| ---------------- | ----- | -------- |
| `src/hooks`      | 73%   | 53%      |
| `src/components` | 55%   | 43%      |

When you add a pure function, add a test and, if it matters to the
numbers, a target.

## How your data is stored

- **Money:** inside the app amounts are rupees and all arithmetic goes through
  `src/services/money/money.ts`, which works in whole paise so nothing drifts. When
  saved (on the phone, in the cloud and in backup files) amounts are stored as
  whole paise with a `dataVersion: 2` marker (`src/services/data/ledgerFormat.ts`).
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
   - `0001_maxledger_init.sql`
   - `0002_write_limits.sql`
   - `0003_drop_unused_source_id.sql`
   - `0004_pre_restore_backup_kind.sql`: adds the `pre_restore` backup kind used
     for copies saved before a restore. Run it before using a build that saves
     those copies; until then the app saves them as manual backups.
   - `0005` to `0008` (welcome email, see below): run them only if you want the
     welcome email. `0005_welcome_emails.sql` creates the table,
     `0006_welcome_email_config.sql` is replaced by
     `0007_welcome_email_gmail.sql` (Resend to Gmail), and
     `0008_welcome_emails_grant.sql` lets the function write the table.
   - `0009_lock_source_id_archive.sql`: removes app users' access to the archive
     table left by `0003`. Run it even without the welcome email.
   - `0010_rate_limits.sql`: limits cloud writes per account (60 ledger saves a
     minute and 2000 a day, 20 backups an hour). Safe to run twice.
   - `0011_signup_limit.sql`: stops new accounts after 100. People who already
     have an account can still sign in.
3. In Authentication > Providers, turn on Google. In Authentication > URL
   Configuration, add the web address the app runs on to the allowed redirect
   URLs. The web app signs in with `redirectTo: window.location.origin`.
4. Put the project URL and publishable key in `src/services/cloud/supabaseConfig.ts`. Both
   are public by design. Never use a service-role key in this app.

## Welcome email (optional)

The app can send one welcome email to a person the first time their Google
account signs in. The Edge Function is `supabase/functions/welcome-email/index.ts`.
It sends only to the address on the sign-in token, only for accounts created in
the last 15 minutes, and once per account (one row per person in
`welcome_emails`). It sends through Gmail.

To turn it on:

1. Run migrations `0005` to `0008` (see Supabase setup).
2. Create a Google app password for the sending Gmail account.
3. Store `gmail_user` and `gmail_app_password` as Edge Function secrets, or in
   Supabase Vault (the function reads Vault through `welcome_email_config()`).
4. Deploy the function, for example with `supabase functions deploy welcome-email`.

Without these steps the app still works; the email is simply not sent.

**Sending limit.** One Gmail account sends every welcome email, and Gmail limits
how many messages an account can send in a rolling 24 hours. Google's published
limit for Google Workspace accounts is 2,000 messages a day, and an account that
goes over is blocked from sending for up to 24 hours. A regular `@gmail.com`
account has a lower limit that is not stated on that page, so check Google's
current help page before a launch or an advert. If many people sign up on one
day, the extra emails simply fail and are retried on that person's next sign-in
only while their account is under 15 minutes old, so some people may never get
one. That is acceptable for a welcome email. Signing in is never affected. Ways
to cope if it matters: send from a Google Workspace address, or move the
function to a mail service built for this (the function sends through one
`nodemailer` call, so only that part changes). Watch for Google security emails
about the sending account, because bulk sending can get an account suspended. The
privacy policy (`privacy.html` and `src/services/legalContent.ts`) describes this
email. Keep it in step if the function changes.

## Firebase setup

Firebase is used only for the native Google account picker and Crashlytics.
Cloud data lives in Supabase. Restrict the Android API key in Google Cloud to
this app's package name and SHA-1, and add the signing SHA-1 of every build you
install, including the Play app signing SHA-1 if you publish on Google Play.

## Project layout

Layers and rules: [ARCHITECTURE.md](ARCHITECTURE.md).

```
src/
  App.tsx            app shell and tabs
  components/        screens and widgets
  hooks/             screen state and actions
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

## Releasing an Android build

- `android-apk-release.yml` is run by hand from the Actions tab. Enter a version
  such as `v1.0.0` (it must not exist yet) and optionally mark it a pre-release.
  It builds and checks a signed release APK, sets the Android `versionCode` from
  the run number, writes a SHA-256 file next to the APK, and publishes a GitHub
  Release from a separate job. The repository must allow Actions to create
  releases.
- Try the first one as a pre-release: install it over your old build, check you
  stay signed in, and check the SHA-256 matches.
- `android-debug-check.yml` builds a debug APK weekly and on pull requests that
  touch native files. It is the check that the Java plugins in `native/android/`
  compile.
- Other workflows: `ci.yml` (checks on pushes to main and on pull requests), `dependency-audit.yml`
  (weekly `npm audit`), `secret-scan.yml`, `update-lockfile.yml` (opens a pull
  request), `diagnose-signing-key.yml` and `supabase-keepalive.yml`.
- Decide the signing key before the first public release (see Android signing):
  changing it later stops installed apps from updating.

## License

Proprietary. © 2026 Sanjay S. All rights reserved. No permission is given to use,
copy, modify or share this code. See [LICENSE](LICENSE).
