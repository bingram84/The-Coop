# Feathers and Fluff

## Development and tests

Install dependencies with Bun (`bun install --frozen-lockfile`) or npm, then run `npm run lint` and `npm run build`.
The Firestore tests use a local demo project, not the configured production project. With Java 21 and Firebase CLI 14 available, run:

```powershell
npx firebase-tools@14 emulators:exec --project demo-the-coop --config firebase.test.json --only firestore "npm test"
```

For the deletion-service tests, install its dependencies with `npm ci --prefix functions` and run both local emulators:

```powershell
npx firebase-tools@14 emulators:exec --project demo-the-coop --config firebase.test.json --only auth,firestore "npm --prefix functions test"
```

## Offline feed changes and exports

Feed changes and approvals are saved on the current device first. They sync while the app is open and online, or after it is reopened on that device. The displayed stock changes after synchronization; an error is shown if synchronization fails. Clearing browser storage can delete unsynchronized changes. Previously opened farm data is also stored on the device for offline access, so use care on shared devices.

Farm exports are available after all records and queued feed changes have synchronized. The JSON export includes farm settings, coops, birds, hutches, rabbits, litters, logs and tasks, but not team access or account data; it is not a full restore. Deleting a verified feed record does not change stock; correct the stock separately if needed.

Farm owners manage hutches and can add or edit rabbits and litters. Workers can submit rabbit and litter records for owner review and edit their own pending records. Rabbit breeding status is maintained manually. Litters track babies as a group; users choose a target age in weeks for each litter, and the app calculates the target date from its birth date. Changing that age or date recalculates the target. Deleting a hutch or parent rabbit leaves related records in place so they can be reassigned.

The offline feed queue requires its corresponding Firestore rules. The deployed rules also contain account-deletion safeguards and enforce maintenance attribution that older app versions cannot supply. The project owner approved deploying these rules despite the older-client incompatibility. Do not point emulator tests at production.

The Team & Plans screen links to the QK Labs contact form for account and data deletion requests. This is a support request, not automatic deletion.

The `functions` directory contains an **unfinished, undeployed** deletion service. The callable endpoint defaults to disabled unless both `COOP_DELETION_ENABLED=true` and `COOP_AUTH_SCOPE_CONFIRMED=true` are set on the server, and the in-app button is hidden unless the build sets `VITE_COOP_ACCOUNT_DELETION=enabled`. None of these flags should be enabled yet. The code targets the named Firestore database and uses deletion locks and retryable jobs; completed jobs and locks are intended to remain for at least 24 hours to prevent old tokens from recreating data. Cached data and unsynced operations can remain on users' devices, and personal information in shared free-text notes requires support.

Failed jobs remain pending and record an attempt count and a sanitized `lastFailure`; orphaned default farms require support review. There is no automatic failure alert yet, so monitoring and an operational response must be established before enabling the service.

Firebase Auth is shared across apps in a Firebase project, not isolated by Firestore database. A historical Farm app configuration points to the same Auth project as The Coop, although the current Farm repository uses a different project. The project owner confirmed the older Farm app and other non-Coop uses of this sign-in project are retired.

`functions/legacyMigration.js` contains an emulator-tested legacy maintenance-name cleanup that defaults to dry-run. It has not been run against production. Before enabling automation, check for legacy maintenance records again now that the new rules prevent old clients from creating them; if any exist, finish the verified backup and migration procedure. Also review orphaned farms and retention, exercise failure and concurrent-write cases, and test deployment of the functions. Older clients cannot complete maintenance tasks under the new attribution rules. The service and local tests are not evidence that production deletion works; do not make that claim in Play Console or the privacy policy.

## Web and Android deployment

The public web build uses `npm run build:hosting` and is deployed to the dedicated Firebase Hosting site using `firebase deploy --only hosting --project gen-lang-client-0134812750`. The QK Labs Cloudflare Worker routes `/feathers-and-fluff/` to that site and redirects older `/the-coop/` links. It also serves a migration worker for the old PWA scope; validate installed old PWAs and their offline data before deploying the routing change. The new path has a separate PWA installation identity. Deploy the named-database rules with `firebase deploy --only firestore --project gen-lang-client-0134812750`; the database is specified in `firebase.json`. The rabbit collections need the new rules before distributing this client, and those same rules include the unfinished deletion and maintenance-attribution changes described above.

The Android package is `us.qklabs.thecoop`. Run `npm run build`, then `node node_modules/@capacitor/cli/bin/capacitor sync android` before building with Gradle. Native Google sign-in uses the Firebase Android configuration. Before distributing a Play build, register the Play app-signing certificate's SHA-1 in Firebase and refresh `android/app/google-services.json`; a debug certificate alone is not sufficient. Test sign-in on an actual Android device before distributing the app.

The adaptive Android launcher uses the same green feather-and-rabbit design as `public/icon.svg`; both round and standard launcher resources use its vector foreground. The existing Android package and Firebase project remain unchanged.

On the configured Windows build machine, set `JAVA_HOME` and `ANDROID_HOME` and run `powershell -File scripts/build-android-release.ps1` to produce the signed release bundle. Its upload key and Windows-user-encrypted password are stored outside the repository in `%USERPROFILE%\.android\the-coop-signing`. Back up the keystore and its password securely; the encrypted password file alone cannot be restored under another Windows account.

The locally built version-code 3 bundle has not completed real-device sign-in and core-workflow testing. The deletion rollout remains unfinished and disabled.

## Advertising and plans

Paid subscriptions cannot be activated until billing is implemented. The free plan temporarily permits two workers in the app; the worker limit is currently enforced by the interface, not by Firestore. Existing paid-plan records are left unchanged.

AdSense is off by default. After the site is approved, configure the publisher's privacy messaging, verify the site's root `ads.txt`, and set the variables in `.env.example` at build time: an exact HTTPS hostname, a display ad unit ID, and `VITE_ADSENSE_MODE=live`. `privacy-test` initializes Google's privacy messaging without manually requesting a display ad. Check account-level Auto ads settings separately; they can affect pages when Google's script is loaded. Ads and privacy controls require live-domain testing and approval by Google.

Android advertising is also off by default. `VITE_ADMOB_MODE=test` uses Google's test units and the sample Android app ID unless `COOP_ADMOB_APP_ID` is set. The Feathers and Fluff unit IDs are listed in `.env.example`; for live mode, copy them into the build configuration and set its Android AdMob app ID in the `COOP_ADMOB_APP_ID` environment variable when building Android. Gradle does not read this variable from Vite's `.env` files. Do not ship the sample app ID as the live configuration. Configure AdMob privacy messaging and test its consent and privacy-options flows before enabling live ads. The native SDK is included in Android builds, so review its data collection for the Play Data safety declaration even while ad requests are disabled.

The Android banner is at the top and reserves space for app content. Signed-in free-plan users may receive an app-open ad on a loading screen and interstitials after at least three screen changes; guests do not receive full-screen ads, and paid plans receive neither format. A server reservation shared by both full-screen formats permits at most 10 per UTC day per signed-in account across devices, with at least three minutes between presentations. Reservations are conservative: a failed or timed-out display can still consume a slot. The last reservation record is retained; the unfinished deletion service is intended to remove it when an account is deleted.

For an Android test-ad release build in PowerShell, set `VITE_ADMOB_MODE=test` and `COOP_ADMOB_APP_ID` to the Feathers and Fluff app ID before running the release build script. This uses Google's test ad units, not the live unit IDs. Build again without test mode before a live release.

Full-screen ads additionally require the `reserveAd` Cloud Function and its `COOP_ADS_ENABLED=true` server setting. It is not deployed or enabled by these changes. Until it is deployed, or when offline or a reservation fails, full-screen ads are skipped. Deploy only the intended function rather than deploying the unfinished deletion service accidentally. Test app-open timing, banner layout, consent, frequency limits, and navigation on a real Android device with test ads before distributing a new bundle. The existing local version-code 3 bundle predates these advertising changes.
