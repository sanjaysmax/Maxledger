# MaxLedger architecture

React, TypeScript and Vite, wrapped for Android with Capacitor.

## Layers

Imports point downwards only.

| Folder           | Holds                                  | May import                    |
| ---------------- | -------------------------------------- | ----------------------------- |
| `src/App.tsx`    | Home screen; connects hooks to screens | anything below                |
| `src/components` | What is shown                          | components, hooks, services   |
| `src/hooks`      | State and actions of a screen          | hooks, services (types above) |
| `src/services`   | Rules, money, storage, sync, exports   | services only                 |

`src/types.ts` and `src/appConfig.ts` are shared by all layers.

## Checked automatically

| Rule                                                 | Where                      |
| ---------------------------------------------------- | -------------------------- |
| A service never imports a component, a hook or `App` | `eslint.config.js`         |
| A hook imports only types from a component or `App`  | `eslint.config.js`         |
| A component never writes the ledger (`setData`)      | `src/architecture.test.ts` |
| A component never imports the cloud code             | `src/architecture.test.ts` |
| A source file has at most 600 lines                  | `eslint.config.js`         |
| No import loops                                      | `src/architecture.test.ts` |
| A component folder imports only what it is allowed   | `src/architecture.test.ts` |

No file is exempt. When a file reaches the limit, split it.

## Folders in services

Files for one area sit together, with their tests.

- `services/help`: Help Centre content, search and progress.
- `services/cash`: Cash Distribution rules, events, clients and team list.
- `services/exports`: PDF, Excel, CSV, reports and downloads.
- `services/pending`: pending payments.
- `services/planner`: recurring entries, forecast and financial calendar.
- `services/insights`: analytics, insights and recommendations.
- `services/categories`: categories, budgets and emoji.
- `services/security`: app lock, biometrics and secure storage.
- `services/money`: paise arithmetic, typed amounts, totals, date checks and formatting.
- `services/saving`: saving on the phone and cloud, backup files and reminders.
- `services/data`: the ledger's shape, merging, restore and record checks.
- `services/reminders`: phone notifications for payments and planner entries.
- `services/ui`: toasts, confirm dialog, back button and motion settings.
- `services/app`: crash and problem reports, guest mode, legal and settings text.
- `services/home`: dashboard order and the transaction list and form rules.
- `services/dates`: dates and date ranges.
- `services/cloud`: sign-in, sync, cloud backups and account deletion.

Folders may use each other in one direction only, never in a circle
(`src/architecture.test.ts`).

Files in `hooks` sit in a folder named for their area.

## Folders in components

Only the app frame (`AppScreens`, `ScreenFrame`, `AppHeader`, `BottomNav`) stays at the top.

- `components/shared`: pieces used by more than one area.
- `components/home`: dashboard and transactions.
- `components/cash`: Cash Distribution and events.
- `components/analytics`: analytics, insights and export panel.
- `components/planner`: recurring entries, forecast and calendar.
- `components/pending`: pending payments.
- `components/categories`: categories and budgets.
- `components/settings`: settings, backup and help.
- `components/auth`: sign-in, welcome and app lock.

A folder imports its own files and `components/shared`. The one exception is
`analytics`, which also uses `planner`. `shared` imports from no other folder, and
no folder imports the app frame. A new folder is added to `MAY_IMPORT` in
`src/architecture.test.ts`.

## Data

- The whole ledger is one document: saved on the phone, and as one versioned
  row in Supabase.
- Money is stored as whole paise (`ledgerFormat.ts`) and added with the
  functions in `services/money/money.ts`, never with plain `+` or `-`.
- Two copies are combined by `services/data/dataMerge.ts`: the newest edit wins for
  each record (`recordMerge.ts`), and deletions are remembered for 365 days.

## Adding things

- A new rule or calculation: a function in `services`, with a test.
- New screen state: a hook in `hooks`, not more `useState` in `App.tsx`.
- A new screen: a component, loaded lazily from `components/AppScreens.tsx`.

## Changing the ledger

Screens call a handler in `hooks/data/useDataHandlers.ts`. The change itself is a function in
`services/data/ledgerChanges.ts`, which also records what it removes so sync keeps it removed.
Both restores, from a file and from the cloud, end in `restoreLedger`.

## Sign-in and cloud from a screen

Screens ask `services/cloud/account.ts` who is signed in, and to sign in or out. Cloud backups
are in `hooks/settings/useCloudBackups.ts`.
