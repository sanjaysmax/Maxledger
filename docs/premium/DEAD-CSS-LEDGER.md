# Dead-CSS ledger (Phase 11)

Date: 2026-12-06. **Nothing was deleted in Phase 11.** See "Update 2026-12-12" at the end for the later safe removal.

Why: removing a legacy rule is only safe with a before/after screenshot of the screen it styles, and no phone or emulator with real data was available. A rule can look dead but still win for one state (empty, loading, error, reduced motion). Deleting blind could make a screen worse, which breaks the rule "no screen looks worse".

## Current counts (measured 2026-12-06, comments included in the `!important` figure)

| Measure                                            | Value                                                                                                            |
| -------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| `!important` in `src/styles/` and `src/styles.css` | 264 text matches. 18 of them sit inside `premium/` comments that say "no !important". Real uses in `premium/`: 0 |
| Hex colours outside `tokens.css`                   | 404 in legacy CSS, 0 in `premium/`                                                                               |
| Infinite animations in code                        | 0 (only comments mention the word)                                                                               |
| `backdrop-filter` rules                            | 2 (`nav.css`, `premium-ui.css`), at the cap                                                                      |

## Removal candidates, in the order to try them

Each batch: remove, build, open the screen at 393 px in empty and filled states, compare with a screenshot taken before, then record the result here. Revert the batch if anything changed.

| Batch | Legacy file or rules                                                                                           | Replaced by                         | Status                                      |
| ----- | -------------------------------------------------------------------------------------------------------------- | ----------------------------------- | ------------------------------------------- |
| 1     | `home-polish.css` (50 lines)                                                                                   | `premium/40-home.css`               | Not removed. Needs Home before/after        |
| 2     | `event-profit.css` (55), `insights-polish.css` (116)                                                           | `premium/120-insights-events.css`   | Not removed                                 |
| 3     | `nav.css` (146) except the blur rule                                                                           | `premium/30-shell.css`              | Not removed. Keep the one `backdrop-filter` |
| 4     | `analytics-polish.css` (312)                                                                                   | `premium/100-analytics.css`         | Not removed                                 |
| 5     | `planner.css` (536)                                                                                            | `premium/110-planner.css`           | Not removed                                 |
| 6     | `pending-polish.css` (505)                                                                                     | `premium/60-pending.css`            | Not removed                                 |
| 7     | `budget-polish.css` (361), `category-polish.css` (256)                                                         | `premium/70-budgets-categories.css` | Not removed                                 |
| 8     | `recurring.css` (318)                                                                                          | `premium/80-recurring.css`          | Not removed                                 |
| 9     | `settings-polish.css` (266), `welcome-polish.css` (188), `app-lock.css` (303), `help.css` (460)                | `premium/130-…` and `premium/140-…` | Not removed                                 |
| 10    | `cash-ui-polish.css` (495), `cash-distribution-premium.css` (171 `!important`), `cash-distribution-polish.css` | `premium/90-cash.css`               | Last. Largest and riskiest                  |
| 11    | Old rules inside `styles.css` (4,447 lines) and `premium-ui.css` (2,184 lines)                                 | the premium layer                   | Last. Remove in small slices                |

A file is only fully dead when every selector in it is overridden by a `premium/` rule or unused by any component. Check that per selector, not per file.

## Update 2026-12-12: unused-class removal

Removed 559 rules (about 60 KB of source) whose class names appear nowhere in `src/**/*.ts(x)` or `index.html`. Such a rule cannot match any element, so no screenshot comparison was needed. Built CSS went from 349.5 kB to 299.8 kB (gzip 52.9 kB to 45.2 kB). Typecheck, lint, 700 tests and `vite build` passed. Not checked on a device.

| File                            | Rules removed |
| ------------------------------- | ------------- |
| `styles.css`                    | 359           |
| `premium-ui.css`                | 98            |
| `cash-distribution-premium.css` | 41            |
| `cash-ui-polish.css`            | 30            |
| `cash-distribution-polish.css`  | 15            |
| `settings.css`                  | 9             |
| `analytics-polish.css`          | 4             |
| `welcome-polish.css`            | 2             |
| `planner.css`                   | 1             |

Deliberately left alone:

- `premium/*`, `motion.css`, `typography.css`, `tokens.css`: unused classes there are toolbox classes (for example `.t-title`, `.mx-card-lift`).
- Classes built at runtime (for example `rec-${status}`) and `[class*=...]` selectors.

Still open: the batches above that need before/after screenshots. Those are rules that are used by a component but overridden by a `premium/` rule. Removing them is not covered by this update.
