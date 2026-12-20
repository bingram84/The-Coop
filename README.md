# The Coop

## Development and tests

Install dependencies with Bun (`bun install --frozen-lockfile`) or npm, then run `npm run lint` and `npm run build`.
The Firestore tests use a local demo project, not the configured production project. With Java 21 and Firebase CLI 14 available, run:

```powershell
npx firebase-tools@14 emulators:exec --project demo-the-coop --config firebase.test.json --only firestore "npm test"
```

## Offline feed changes and exports

Feed changes and approvals are saved on the current device first. They sync while the app is open and online, or after it is reopened on that device. The displayed stock changes after synchronization; an error is shown if synchronization fails. Clearing browser storage can delete unsynchronized changes. Previously opened farm data is also stored on the device for offline access, so use care on shared devices.

Farm exports are available after all records and queued feed changes have synchronized. The JSON export includes farm settings, coops, birds, logs and tasks, but not team access or account data; it is not a full restore. Deleting a verified feed record does not change stock; correct the stock separately if needed.

The `firestore.rules` changes must be deployed to the configured Firebase database before the offline feed queue can synchronize. Deploying rules is a separate operation; do not point emulator tests at production.

## Web and Android deployment

The public web build uses `npm run build:hosting` and is deployed to the dedicated Firebase Hosting site using `firebase deploy --only hosting --project gen-lang-client-0134812750`. The QK Labs Cloudflare Worker routes `/the-coop/` to that site. Deploy the named-database rules with `firebase deploy --only firestore --project gen-lang-client-0134812750`; the database is specified in `firebase.json`.

The Android package is `us.qklabs.thecoop`. Run `npm run build`, then `node node_modules/@capacitor/cli/bin/capacitor sync android` before building with Gradle. Native Google sign-in uses the Firebase Android configuration. Before distributing a Play build, register the Play app-signing certificate's SHA-1 in Firebase and refresh `android/app/google-services.json`; a debug certificate alone is not sufficient. Test sign-in on an actual Android device before distributing the app.

On the configured Windows build machine, set `JAVA_HOME` and `ANDROID_HOME` and run `powershell -File scripts/build-android-release.ps1` to produce the signed release bundle. Its upload key and Windows-user-encrypted password are stored outside the repository in `%USERPROFILE%\.android\the-coop-signing`. Back up the keystore and its password securely; the encrypted password file alone cannot be restored under another Windows account.

## Advertising and plans

Paid subscriptions cannot be activated until billing is implemented. The free plan temporarily permits two workers in the app; the worker limit is currently enforced by the interface, not by Firestore. Existing paid-plan records are left unchanged.

AdSense is off by default. After the site is approved, configure the publisher's privacy messaging, verify the site's root `ads.txt`, and set the variables in `.env.example` at build time: an exact HTTPS hostname, a display ad unit ID, and `VITE_ADSENSE_MODE=live`. `privacy-test` initializes Google's privacy messaging without manually requesting a display ad. Check account-level Auto ads settings separately; they can affect pages when Google's script is loaded. Ads and privacy controls require live-domain testing and approval by Google.
