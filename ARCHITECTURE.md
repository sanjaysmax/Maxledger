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
| A source file has at most 600 lines                  | `eslint.config.js`         |
| No import loops                                      | `src/architecture.test.ts` |

Files that were already longer than 600 lines are listed in `eslint.config.js`
with a limit of 1,200. Do not add to that list; split the new code instead.

## Data

- The whole ledger is one document: saved on the phone, and as one versioned
  row in Supabase.
- Money is stored as whole paise (`ledgerFormat.ts`) and added with the
  functions in `services/money.ts`, never with plain `+` or `-`.
- Two copies are combined by `services/dataMerge.ts`: the newest edit wins for
  each record, and deletions are remembered for 365 days.

## Adding things

- A new rule or calculation: a function in `services`, with a test.
- New screen state: a hook in `hooks`, not more `useState` in `App.tsx`.
- A new screen: a component, loaded lazily from `components/AppScreens.tsx`.
