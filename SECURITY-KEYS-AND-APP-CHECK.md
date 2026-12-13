# MaxLedger: restrict the Firebase keys

Your project: `maxledger-full` (project number 848437171884)
Android package: `com.sanjays.maxledger.full`

Cloud data now lives in Supabase and is protected by its row-level security.
Firebase is used only for the native Google account picker and Crashlytics.
The old Firestore database is no longer used by the app.

| Key         | Starts with     | Status                                                                   |
| ----------- | --------------- | ------------------------------------------------------------------------ |
| Web key     | `AIzaSyBNPE...` | No longer used by the app (it was only in the removed old-Firebase code) |
| Android key | `AIzaSyDt7N...` | Used by the native Google sign-in plugin                                 |

## Part A: restrict the keys (about 15 minutes, no code)

Open https://console.cloud.google.com, choose the project `maxledger-full`,
then **APIs & Services -> Credentials**. Under "API keys", tap a key's name to
open it. (If your phone shows a cramped page, use "Desktop site" in the browser
menu.)

### Android key (`AIzaSyDt7N...`)

1. **Application restrictions** -> Android apps -> Add an item:
   - Package name: `com.sanjays.maxledger.full`
   - SHA-1 certificate fingerprint: `A3:36:4A:69:70:87:36:6E:FA:AA:13:A5:DF:47:C9:A9:1A:8B:C2:CE`
2. **API restrictions** -> Restrict key -> tick:
   - Identity Toolkit API
   - Token Service API
   - Firebase Installations API
3. Save.

### Web key (`AIzaSyBNPE...`)

The app no longer uses it. After the Android key test below passes on a
released build, delete this key. Until then, you can set its API restrictions
to a single API so it can do little.

### Test (wait about 5 minutes after saving)

1. Install the newest APK and sign out, then sign in with Google.
2. Add a transaction, close and reopen the app, confirm it syncs.
3. Backups -> create a manual backup, then check it appears in the list.

If sign-in or sync breaks, the error text names the blocked API (for example
`API_KEY_SERVICE_BLOCKED`). Add that API to the key. To undo everything quickly,
open the key and set API restrictions back to "Don't restrict key".

### Tidy the old fingerprints (optional)

Your `google-services.json` lists 5 SHA-1 fingerprints. Only
`A3:36:4A:69:70:87:36:6E:FA:AA:13:A5:DF:47:C9:A9:1A:8B:C2:CE` is your permanent key. The other four belong to keys that were lost.
Firebase Console -> Project settings -> your Android app -> delete the four old
fingerprints, download the new `google-services.json`, replace it in the repo.

## Old Firestore data

The app can no longer delete the old Firestore copy. If you no longer need it,
delete the data in Firebase Console -> Firestore Database.

## App Check

Firebase App Check protected Firestore. The app no longer uses Firestore, so
App Check adds nothing for your data now. Your data is protected by Supabase
row-level security instead. You can skip it.
