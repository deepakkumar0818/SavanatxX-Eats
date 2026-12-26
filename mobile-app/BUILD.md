# Building The Coterie House app

The app is built by EAS, the build service of Expo. No Android Studio and no Mac is needed. All commands are run in `mobile-app`, inside the git repository: the app also uses files of `website-next`, and EAS sends both.

## Once, before the first build

1. Make a free account at expo.dev.
2. Sign in and connect the project:
   ```
   npm install
   npx eas-cli@latest login
   npx eas-cli@latest init
   ```
   `init` shows a project id. Because `app.config.ts` is code, EAS cannot write it there. Set it for the builds and on your computer:
   ```
   npx eas-cli@latest env:create --name EAS_PROJECT_ID --value <project id> --environment production --visibility plaintext
   ```
   Repeat this for the environments `preview` and `development`, and put `EAS_PROJECT_ID=<project id>` into `mobile-app/.env`.
3. The server must run the version of this repository. With an older server the staff side misses "Completed", the delivery history and the QR scanner, customers get no notifications, and a cash order with a lost answer could be saved twice.

## Environment

Copy `.env.example` to `.env` for your computer. For builds the values are in `eas.json` or in the EAS environment.

| Name | Needed | Meaning |
|---|---|---|
| `EXPO_PUBLIC_API_URL` | no | Address of the server. Empty: the live website |
| `EAS_PROJECT_ID` | for builds and push | From `eas init` |
| `EXPO_OWNER` | only for a team account | Name of the Expo account |
| `GOOGLE_SERVICES_JSON` | for push on Android | File from Firebase, given to EAS as a secret file |
| `ALLOW_HTTP` | no | `yes` only in test profiles |

No secret belongs in the app. The keys of Razorpay, Supabase and Cloudinary are on the server only (`website-next/.env.example`). For an online payment the server gives the app the public Razorpay key id.

## Builds for Android

| What | Command | Result |
|---|---|---|
| Development build | `npx eas-cli@latest build -p android --profile development` | APK that loads the code from your computer (`npx expo start --dev-client`) |
| Debug APK | `npx eas-cli@latest build -p android --profile debug-apk` | APK for testing |
| Production APK | `npx eas-cli@latest build -p android --profile production-apk` | APK to install directly on phones |
| Production AAB | `npx eas-cli@latest build -p android --profile production` | File for the Google Play Store |

At the first build EAS offers to make a signing key. Say yes and **keep a copy**: `npx eas-cli@latest credentials`. An app in the Play Store can only be updated with the same key.

When a build is finished, EAS shows a link and a QR code. Open it on the phone and allow the installation.

Package name: `com.thecoteriehouse.restaurant`. For every new Play Store version raise `version` in `app.config.ts`; EAS counts the build number.

## iPhone and iPad

An Apple Developer account (paid, yearly) is needed. EAS makes the certificates after signing in with it.

| What | Command | Result |
|---|---|---|
| Simulator | `npx eas-cli@latest build -p ios --profile ios-simulator` | App for the simulator of a Mac, no Apple account |
| TestFlight, App Store | `npx eas-cli@latest build -p ios --profile production` | File for App Store Connect |
| Hand it in | `npx eas-cli@latest submit -p ios --profile production` | Appears in TestFlight |

Bundle identifier: `com.thecoteriehouse.restaurant`. App Store Connect also asks for screenshots, the address of the privacy policy (`/privacy` of the website) and a customer and a staff login for the reviewers. Apple asks for a way to delete the account inside an app in which customers can register: this does not exist on the server yet, see the open points in CUSTOMER_APP_IMPLEMENTATION_PROGRESS.md. Google Play has the same rule.

## Opening QR codes in the app

A QR code on a table always opens the website. To let it open the app when it is installed, the website must confirm that the app is its own. This needs values that exist after the first build:

1. Android: `npx eas-cli@latest credentials` shows the SHA-256 fingerprint of the signing key (Play Store: also the one under App signing). Put this into `website-next/public/.well-known/assetlinks.json`:
   ```json
   [{ "relation": ["delegate_permission/common.handle_all_urls"], "target": { "namespace": "android_app", "package_name": "com.thecoteriehouse.restaurant", "sha256_cert_fingerprints": ["<fingerprint>"] } }]
   ```
2. iOS: put this into `website-next/public/.well-known/apple-app-site-association`, served as `application/json`:
   ```json
   { "applinks": { "details": [{ "appIDs": ["<Apple team id>.com.thecoteriehouse.restaurant"], "components": [{ "/": "/t/*" }, { "/": "/receipt/*" }] }] } }
   ```

Until then customers use "Scan table QR" in the app.

## Push notifications

Everything else works without this part.

1. In the Firebase console make a project and add an Android app with the package name above. Download `google-services.json`. It is not in git.
2. Give it to EAS as a file:
   ```
   npx eas-cli@latest env:create --name GOOGLE_SERVICES_JSON --type file --value ./google-services.json --environment production --visibility secret
   ```
3. In Firebase make a key for the service account (Project settings, Service accounts) and give it to EAS with `npx eas-cli@latest credentials`, Android, Google Service Account, Push Notifications (FCM V1). This key is secret: it never belongs in the app, in git or in a chat.
4. Run `website-next/src/server/db/migrations/008_push_devices.sql` in the SQL editor of Supabase. It makes two new tables (phones of staff, phones of customers) and changes nothing else.
5. For iPhones EAS makes the push key by itself when it asks.
6. Build again. Staff: More, your profile, Notifications. Customers: the page after an order, or My Account.

## Trying it without a build

`npx expo start` and the app **Expo Go** (same SDK version) show most screens. Push notifications and online payment need a real build.

To use a server on your computer, set `EXPO_PUBLIC_API_URL=http://<address of the computer in the Wi-Fi>:5173` in `mobile-app/.env`. Take care: the local website uses the live database, so test orders are real orders.

## Checks

```
npm run typecheck
npm run doctor
npm run bundle
npm run bundle:ios
```

## If something does not work

| Problem | Reason |
|---|---|
| "The website does not know this yet" | The server is older than the app. Publish the website. |
| "No connection" with a local server | Phone and computer are not in the same Wi-Fi, or the firewall blocks the port. Production builds only allow https. |
| Notifications say they need a real build | Expo Go is used, or the project id is missing. |
