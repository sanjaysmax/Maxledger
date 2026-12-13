# MaxLedger premium frontend: progress

Last updated: 2026-12-13.

## Phase status

| Phase                                     | Status                       | Note                                                        |
| ----------------------------------------- | ---------------------------- | ----------------------------------------------------------- |
| 1 Foundation                              | Done                         | Reported complete by the owner. Not re-verified in Phase 11 |
| 2 Typography                              | Done                         | Same                                                        |
| 3 Primitives                              | Done                         | Same                                                        |
| 4 Shell and navigation                    | Done                         | Same                                                        |
| 5 Home                                    | Done                         | Same                                                        |
| 6 Forms and sheets                        | Done                         | Same                                                        |
| 7 Money screens                           | Done                         | Same                                                        |
| 8 Insight screens                         | Done                         | Same                                                        |
| 9 Settings and support screens            | Done                         | Same                                                        |
| 10 Motion layer                           | Done                         | Same                                                        |
| 11 Accessibility, performance, release QA | Implemented, partly verified | See below                                                   |

## Phase 11: what changed

- New `src/styles/premium/160-a11y.css`: raises these controls to 44 px (`--hit`) with no visual change: Analytics Monthly/Yearly/Custom tabs, filter tabs, empty-state action button, Distribution tabs, Budgets Excel button, and the Home, Budgets and Categories search fields.
- Same file, header fit: the sync pill now shows icon only at 420 px and below. Before, at 381 to 413 px wide the header needed 413 px and pushed the balance eye button off the screen edge.
- New `src/styles/premium/170-perf.css`: `content-visibility: auto` on Home day groups from the sixth down.
- `src/styles/index.css`: imports the two new files last.
- `src/components/CashDistribution.tsx`: removed one unused `eslint-disable` comment. No logic change.
- New `docs/premium/DEAD-CSS-LEDGER.md`. No CSS was deleted.
- Not changed: `src/services/*`, saved data, backup, Firebase, Supabase, dependencies.

## Phase 11: QA table

| Check                                          | Result                                                                                                         | How it was run                                                                                                                                                                                                       |
| ---------------------------------------------- | -------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm run typecheck`                            | Passed (exit 0)                                                                                                | Run in this session                                                                                                                                                                                                  |
| `npm run lint`                                 | Passed, 0 errors, 0 warnings                                                                                   | Run in this session                                                                                                                                                                                                  |
| `npm test`                                     | Passed, 51 files, 585 tests                                                                                    | Run in this session                                                                                                                                                                                                  |
| `npm run test:coverage`                        | Passed (exit 0), thresholds met                                                                                | Run in this session                                                                                                                                                                                                  |
| `npm run build`                                | Passed                                                                                                         | Run in this session                                                                                                                                                                                                  |
| `npm run format:check`                         | **Failed: 135 files** (149 by 2026-12-13)                                                                      | Fixed in the 2026-12-13 round below: one separate formatting commit, and CI now enforces it                                                                                                                          |
| GitHub Actions run                             | **Not run**                                                                                                    | Needs the owner to tap "Run workflow"                                                                                                                                                                                |
| Touch targets, labels, page width              | Checked in desktop Chromium at 360, 393 and 412 px                                                             | Seven main tabs only, with and without 180 sample transactions. Result: no tap target under 44 px left (the sync pill counts as met because of its 44 px touch area), no unlabeled control, no page overflow         |
| `content-visibility`                           | Checked in desktop Chromium                                                                                    | Groups 1 to 5 stay visible, groups 6+ are `auto`, no console errors. Page height shifted by about 450 px on scrolling to the bottom with the first estimate (180 px); estimate raised to 220 px, **not re-measured** |
| Physical device (TalkBack, 120 Hz, frame rate) | **Not tested**                                                                                                 | No device was available                                                                                                                                                                                              |
| Contrast 4.5:1                                 | **Not measured**                                                                                               | Not part of this session's checks                                                                                                                                                                                    |
| Screens not swept                              | Help, Forecast, Calendar, Planner, Event Profit, Smart Insights, Recurring, sheets, dialogs, Welcome, App Lock | Need sign-in or data states the test setup did not cover                                                                                                                                                             |

## Phase 11: bundle

| Chunk                   | Size (gzip)     | Note                                                                                                                                    |
| ----------------------- | --------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| `jspdf`                 | 358 kB (118 kB) | Already loaded only when exporting. No change needed                                                                                    |
| `html2canvas`           | 202 kB (48 kB)  | Same                                                                                                                                    |
| `chartTheme` (Recharts) | 396 kB (109 kB) | Already loaded only on Analytics and Forecast                                                                                           |
| Main `index`            | 983 kB (299 kB) | Unchanged. Large because the Supabase client (about 800 kB of source) is bundled in. Splitting it touches sign-in, so it was left alone |

## 2026-12-13: security, correctness and cleanup round

Done from a review list of 12 items. Checked in a sandbox copy of the project: `npm run typecheck`, `npm run lint`, `npm test` (70 files, 764 tests) and `npm run build` all passed. `npm audit --omit=dev --audit-level=high` found 0 vulnerabilities. **Not tested on a phone. The Android build was not run.**

| Item                      | What changed                                                                                                                                                                                           | Status                                                                                         |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------- |
| 1 Signing password        | Release workflow no longer falls back to `android`; it stops if `ANDROID_KEYSTORE_PASSWORD` is missing or wrong. Old `android` probe removed from `diagnose-signing-key.yml`                           | Implemented by the owner and checked in code                                                   |
| 2 Keystore in run summary | `create-signing-key-no-token.yml` removed; no workflow prints the keystore                                                                                                                             | Implemented. Old runs must still be deleted by the owner, and key rotation decided             |
| 3 Database limits         | `supabase/migrations/0002_write_limits.sql`: 25 MB size cap, newest 5 backups per kind, feedback email taken from the account, 20 reports a day. `src/services/feedback.ts` shows the limit message    | Implemented. Not run against a live database in this session                                   |
| 6 Unpinned actions        | All four actions pinned to commit hashes; Dependabot updates them weekly. `@capacitor/assets@3.0.5` stays pinned by version only                                                                       | Implemented. First GitHub run after the change still to be confirmed                           |
| 7 Rounding mismatch       | `validateAmount` now uses `round2`, the same function Save uses                                                                                                                                        | Verified by tests                                                                              |
| 8 Lenient `Number()`      | `validateAmount` rejects `1e5`, `0x10` and similar: plain digits only                                                                                                                                  | Verified by tests                                                                              |
| 10 `App.tsx` size         | 2,197 lines to 1,740. New: `src/services/transactionList.ts` (filter, sort, day grouping, `dayLabel`, 11 tests), `src/components/TransactionList.tsx`, `TransactionForm.tsx`, `TransactionFilters.tsx` | Implemented. Display code moved without changes; no component tests exist, so check on a phone |
| 11 CI enforcement         | `format-all.yml` formatted all files in one commit; `ci.yml` now fails on formatting and on high `npm audit` findings                                                                                  | Formatting branch created; merge to be confirmed by the owner                                  |

Left on purpose:

- Item 4 (app lock is a casual lock), item 5 (`legacy_uid` only affects the user's own device) and item 9 (a device with a clock set in the past loses sync conflicts) are design limits.
- Cloud sync code stays in `App.tsx`. It is tied to Undo and delete handling and has no hook tests. Do not move it until tests exist.

## Open items for the owner

1. Confirm the `format-all` pull request is merged and CI is green on `main`.
2. Delete the old workflow runs that printed the keystore, and decide whether to rotate the signing key (a new key changes the SHA-1 used for Google sign-in).
3. Test on the phone and record the result here: tab changes, Home scroll height (the `content-visibility` estimate is still not re-measured), TalkBack on icon buttons, 3-button and gesture navigation, add/edit form, filters and search, delete then Undo.
4. Measure contrast (4.5:1) on muted text.
5. Decide whether to add `@capacitor/assets` to `devDependencies` so its integrity is checked.
6. Decide whether to lazy-load the Supabase client (separate, approved task).
7. Work through the dead-CSS ledger one batch at a time.
