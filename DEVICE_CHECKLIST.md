# Device checklist: sign-in, export and app lock

Run on a real phone before sharing a new APK. Use a test Google account and made-up
entries. Take a backup first (Settings > Backup > Backup data).

Build: ______ Phone and Android version: ______ Date: ______

## Install

- [ ] Install over the old build without uninstalling. Entries are all there and you stay signed in.

## Sign-in

- [ ] Continue with Google opens the account picker and signs in.
- [ ] Close the picker without choosing. No crash, and the button works again.
- [ ] Close and reopen the app. You are still signed in.
- [ ] Turn on airplane mode and reopen. Your entries still show.
- [ ] Add an entry, sign out at once, then Continue as guest. The entry does not show.
- [ ] Sign in with a second account. It shows neither the first account's nor the guest's entries.
- [ ] Sign back in with the first account. The entry is there.

## Export (files go to Download/MaxLedger)

For each export, check the "Saved to" message, then Open and Share.

- [ ] Analytics: PDF, Excel and CSV.
- [ ] Pending Payments: PDF, Excel and CSV.
- [ ] Budgets: Excel.
- [ ] Cash Distribution: bills PDF, one receipt PDF and the event profit Excel.
- [ ] Settings > Backup: Export all data to Excel, and Backup data.
- [ ] Export the same report twice. Both files open.
- [ ] Close the share sheet without sending. No error shows.
- [ ] Restore the backup file with the test account. Entry count and totals match.

## App lock (Settings > Security)

- [ ] Set a PIN. Close and reopen the app: it asks for the PIN.
- [ ] Enter one wrong PIN. It says 4 tries are left.
- [ ] Enter 5 wrong PINs in all. A 30 second wait starts and is still there after reopening.
- [ ] During a wait, move the phone date forward. The wait does not end early. Put the date back.
- [ ] Set "After 1 minute". Leave for 20 seconds: no lock. Leave for over 1 minute: locked.
- [ ] Set "Immediately". Switch apps and come back: locked.
- [ ] Turn on fingerprint. It unlocks, and "Use PIN" lets you type the PIN instead.
- [ ] Turning fingerprint off asks for a scan.
- [ ] Remove the PIN with fingerprint on. The fingerprint lock stays.
- [ ] Signed in: "Forgot PIN?" or "Can't unlock?" signs out. Sign in again: data returns.
- [ ] Guest, test data only: "Forgot PIN?" erases the guest ledger after you confirm.

Note anything that fails, with the step and what you saw.
