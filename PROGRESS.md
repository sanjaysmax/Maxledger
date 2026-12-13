# MaxLedger premium frontend: progress

Last updated: 2026-12-06.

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
| `npm run format:check`                         | **Fails: 135 files**                                                                                           | Already failing before Phase 11. CI marks this step report-only (`continue-on-error`). Not fixed, because reformatting 135 files would bury real changes                                                             |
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

## Open items for the owner

1. Run the GitHub Actions workflow and record the result here.
2. Test on the phone: tab changes, Home scroll, TalkBack on icon buttons, 3-button and gesture navigation.
3. Decide whether to reformat the 135 files (`npm run format`) as one separate commit.
4. Decide whether to lazy-load the Supabase client (separate, approved task).
5. Work through the dead-CSS ledger one batch at a time.
