#!/usr/bin/env bash
# Patches the generated android/ project. Used by both Android workflows, so the
# debug check tests exactly what a release applies. Run from the repository root,
# after "npx cap add android". Every patch is checked and stops the build if it
# did not take.
set -euo pipefail

fail() {
  echo "::error::$1"
  exit 1
}

MANIFEST=android/app/src/main/AndroidManifest.xml

# Native plugins (a new plugin is added here and in MainActivity.java).
DIR=android/app/src/main/java/com/sanjays/maxledger/full
mkdir -p "$DIR"
for FILE in DownloadsPlugin SecureClockPlugin SecureStorePlugin MainActivity; do
  cp "native/android/$FILE.java" "$DIR/$FILE.java"
done
ls -la "$DIR"

# Only the three folders the app saves exports into can be opened or shared
# from other apps. The app's private files, its cache and the rest of the
# phone's storage are not exposed.
PATHS=android/app/src/main/res/xml/file_paths.xml
mkdir -p "$(dirname "$PATHS")"
cat > "$PATHS" <<'XML'
<?xml version="1.0" encoding="utf-8"?>
<paths xmlns:android="http://schemas.android.com/apk/res/android">
    <external-path name="downloads_maxledger" path="Download/MaxLedger/" />
    <external-path name="documents_maxledger" path="Documents/MaxLedger/" />
    <external-files-path name="app_exports" path="MaxLedger/" />
</paths>
XML
if grep -q 'path="\."' "$PATHS"; then fail "file_paths.xml exposes a whole folder."; fi

# Payment reminder notifications (Android 13+).
if ! grep -q "android.permission.POST_NOTIFICATIONS" "$MANIFEST"; then
  sed -i 's#<application#<uses-permission android:name="android.permission.POST_NOTIFICATIONS" />\n    <application#' "$MANIFEST"
fi
grep -q "android.permission.POST_NOTIFICATIONS" "$MANIFEST" ||
  fail "Could not add the notifications permission."

# Firebase configuration.
cp google-services.json android/app/google-services.json

# Google sign-in dependencies.
sed -i "/ext {/a\\    rgcfaIncludeGoogle = true\\n    androidxCredentialsVersion = '1.3.0'" android/variables.gradle
grep -q "rgcfaIncludeGoogle = true" android/variables.gradle ||
  fail "Google sign-in setting was not added to variables.gradle."
grep -q "androidxCredentialsVersion" android/variables.gradle ||
  fail "Credentials version was not added to variables.gradle."

# Firebase Crashlytics.
sed -i "/com.google.gms:google-services/a\\        classpath 'com.google.firebase:firebase-crashlytics-gradle:3.0.2'" android/build.gradle
echo "apply plugin: 'com.google.firebase.crashlytics'" >> android/app/build.gradle
grep -q "firebase-crashlytics-gradle" android/build.gradle ||
  fail "Crashlytics classpath was not added to android/build.gradle."
grep -q "com.google.firebase.crashlytics" android/app/build.gradle ||
  fail "Crashlytics plugin was not applied in android/app/build.gradle."

# Android backup would copy the ledger, the sign-in token and the app lock off
# the phone, so it is switched off.
sed -i 's/android:allowBackup="true"/android:allowBackup="false"/' "$MANIFEST"
grep -q 'android:allowBackup="false"' "$MANIFEST" ||
  fail "Could not turn off Android backup in the manifest."

echo "Android patches applied."
