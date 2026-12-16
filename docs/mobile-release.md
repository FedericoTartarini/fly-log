# Mobile Release Guide (Capacitor -> Google Play & App Store)

FlyLog uses [Capacitor](https://capacitorjs.com/) to package the Vite production bundle (`dist/`) into native iOS and Android binaries under `app.flylog.mobile`. This setup is also the pilot template for **Sports Heat Tool** and **Comfort Tool**.

## Why Capacitor (instead of a PWA URL wrapper)

- **Bundled local assets (`webDir: "dist"`)**: Never wraps a remote URL; the app launches offline and avoids plain-wrapper rejections on Google Play and Apple Guideline 4.2.
- **Native shell integration**: Safe-area insets (`viewport-fit=cover` + `--fl-safe-top` / `--fl-safe-bottom`), status bar theme syncing, splash screen, Android hardware back-button routing, and light haptics live in `src/utils/nativePlatform.ts`.
- **Single codebase**: Web/PWA deployment on Netlify stays unchanged; Service Worker registration is skipped automatically on native platforms.

## Local Development

### Prerequisites
- **iOS**: macOS + Xcode (Swift Package Manager is used automatically by Capacitor 9; no CocoaPods setup needed).
- **Android**: Android Studio + JDK 21 (optional locally if you rely on GitHub Actions to build `.aab` bundles).

### Commands
```bash
# Build web assets and sync into ios/ and android/
npm run cap:sync

# Sync and open Xcode (select your Personal Team under Signing & Capabilities)
npm run cap:ios

# Sync and open Android Studio
npm run cap:android

# Sync package.json version and build number into native projects
npm run mobile:version -- --version 0.1.0 --build 1
```

## Automated Store Pipeline (`.github/workflows/mobile-release.yml`)

Trigger a release either by pushing a tag (`git tag mobile-v0.1.1 && git push origin mobile-v0.1.1`) or manually via **Actions -> Mobile Release -> Run workflow**.

- Set **`dry_run: true`** to verify unsigned Android `.aab` and iOS Simulator builds before configuring store secrets.
- Every run automatically increments the native build number (`versionCode` on Android, `CFBundleVersion` on iOS) using `github.run_number`.

### Required GitHub Secrets

#### Web / Firebase build env vars (so the bundled app talks to production Firebase)
- `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_STORAGE_BUCKET`, `VITE_FIREBASE_MESSAGING_SENDER_ID`, `VITE_FIREBASE_APP_ID`, `VITE_FIREBASE_MEASUREMENT_ID`, `VITE_RECAPTCHA_SITE_KEY`, `VITE_CARTO_API_KEY`
- Optional repository variable: `VITE_API_BASE_URL` (defaults to `https://fly-log.netlify.app`)

#### Android (Google Play)
1. Generate an upload keystore once (keep it backed up safely):
   ```bash
   keytool -genkey -v -keystore upload-keystore.jks -keyalg RSA -keysize 2048 -validity 10000 -alias upload
   base64 -i upload-keystore.jks | pbcopy
   ```
2. Add secrets:
   - `ANDROID_KEYSTORE_BASE64`
   - `ANDROID_KEYSTORE_PASSWORD`
   - `ANDROID_KEY_ALIAS` (e.g. `upload`)
   - `ANDROID_KEY_PASSWORD`
   - `GOOGLE_PLAY_SERVICE_ACCOUNT_JSON` (Google Cloud service account linked in Play Console -> Setup -> API access with release permissions)
3. **One-time Play Console step**: Google Play requires the very first `.aab` to be uploaded manually in Play Console to create the app entry; all subsequent releases upload automatically via GitHub Actions.

#### iOS (App Store Connect / TestFlight)
1. Create an App ID (`app.flylog.mobile`) and App Store Connect record.
2. Export an **Apple Distribution** `.p12` certificate and an **App Store** provisioning profile for `app.flylog.mobile`.
3. Create an App Store Connect API Key (Users & Access -> Integrations -> App Store Connect API -> App Manager role) and download the `.p8` file.
4. Add secrets:
   - `APPLE_TEAM_ID`
   - `APPLE_CERTIFICATE_BASE64`
   - `APPLE_CERTIFICATE_PASSWORD`
   - `APPLE_PROVISIONING_PROFILE_BASE64`
   - `APP_STORE_CONNECT_API_KEY_ID`
   - `APP_STORE_CONNECT_ISSUER_ID`
   - `APP_STORE_CONNECT_API_KEY_BASE64`

## Google Play Personal Account: 14-Day Closed Testing Playbook

Personal Google Play accounts require **at least 12 opted-in testers continuously for 14 days** before applying for Production access. To avoid "more testing required" rejections:

1. Upload the initial build to the **Closed Testing (`alpha`)** track and recruit 15–20 testers (buffer above 12).
2. During the 14-day window, push **2–3 real versioned updates** via `mobile-release.yml` (each automatically increments `versionCode`) paired with Firebase/web updates and short release notes.
3. Have testers actually open the app across multiple days and submit feedback in Play Console / email so active engagement is recorded.

## Phase 2: Store Review Compliance Checklist (Before Public Submission)

Before submitting FlyLog for public App Store / Google Play review (not required to test Phase 1 locally or on internal tracks):

- [x] **In-App Account Deletion**: Implemented in `src/components/AccountMenu.jsx` and `src/firebaseClient.ts` (`deleteCurrentUserAccount`) to remove all user Firestore flights and delete the Firebase Auth account (with password/recent-login re-authentication).
- [x] **Privacy Policy URL**: Added `/privacy` (`src/pages/Privacy.jsx`), linked from both the footer and Account menu; complete App Store Privacy Nutrition Labels + Google Play Data Safety form when submitting.
- [ ] **Native Google Sign-In + Sign in with Apple** *(or email-only v1)*: Replace `signInWithPopup` on native (`src/firebaseClient.ts`) with `@capacitor-firebase/authentication` and add **Sign in with Apple** (mandatory under Apple Guideline 4.8 whenever third-party login is offered), or hide Google Sign-In on native for v1.
- [ ] **Native Firebase App Check**: Wire iOS App Attest / Android Play Integrity on native so AI flight parsing and flight status checks do not rely on web reCAPTCHA.

## Porting This Setup to Sports Heat Tool & Comfort Tool

Copy these reusable files and adjust `appId`, `appName`, and `DEFAULT_NATIVE_API_BASE_URL`:
1. `capacitor.config.ts`
2. `src/utils/nativePlatform.ts`
3. `scripts/sync-mobile-version.mjs`
4. `.github/workflows/mobile-release.yml`
5. Safe-area viewport meta (`viewport-fit=cover`) + `--fl-safe-top` / `--fl-safe-bottom` CSS tokens
6. *(Recommended for utility apps)* Add 1–2 high-value native plugins (e.g. `@capacitor/geolocation`, `@capacitor/local-notifications`, `@capacitor/share`) to strengthen native functionality during App Store 4.2 review.
