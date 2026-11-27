# Deployment — MLT Pathshala

## 1. Firebase backend (rules, indexes, Functions)

Prerequisites: Firebase project created, `firebase use --add` pointing
at the real project, Razorpay secrets set (see
`docs/FIREBASE_SETUP.md` steps 9–10).

```bash
cd mlt-pathshala
firebase deploy --only firestore:rules,firestore:indexes,storage,functions
```

Deploy pieces separately when iterating:

```bash
firebase deploy --only firestore:rules
firebase deploy --only firestore:indexes
firebase deploy --only storage
firebase deploy --only functions
firebase deploy --only functions:createRazorpayOrder,functions:verifyRazorpayPayment
```

After a Functions deploy, copy the `verifyRazorpayWebhook` URL from
the output into Razorpay Dashboard → Settings → Webhooks (events
`payment.captured`, `payment.failed`).

> **The admin dashboard is NOT deployed here.** `firebase.json`
> deliberately has no `hosting` section — the admin dashboard deploys
> on Vercel (§3). Do not add Firebase Hosting for it unless the
> deployment decision changes.

### Rollback

- Rules: redeploy the previous `firestore.rules` / `storage.rules`
  from git history (`git log` → `git checkout <sha> -- firestore.rules`).
- Functions: `firebase functions:delete <name>` for a bad function, or
  redeploy the previous git revision of `functions/`.

## 2. Android app — APK / AAB (Play Console) [OWNER]

1. **Build a signed release bundle** (from `android/`):

   ```bash
   cd android
   ./gradlew bundleRelease   # AAB for Play Store (preferred)
   ./gradlew assembleRelease # APK for direct distribution / testing
   ```

   Signing config lives in `android/` (release keystore — the keystore
   file and its passwords are owner secrets, never committed).
2. **Play Console** ([OWNER] — needs the Play developer account):
   - Create the app, complete the store listing, content rating,
     privacy policy, and data-safety form (note: Phone/ Google sign-in,
     FCM, Razorpay payment data).
   - Upload the AAB to an **internal testing** track first; promote to
     closed → open testing → production after testing.
   - **App signing:** Play App Signing is the default. Add the Play
     Console's *App signing key certificate* SHA-1 to the Firebase
     Console Android app fingerprints (see `docs/FIREBASE_SETUP.md`
     step 6), or Google Sign-In will break in production builds.
   - Versioning: bump `versionCode` / `versionName` on every release.
3. **Pre-launch checks:** run the release build on a real device —
   Google sign-in, phone OTP, a test-mode Razorpay purchase, a
   protected note (FLAG_SECURE, no file in public storage), a
   downloadable book (file lands in Downloads / opens externally).
4. **Testing tracks:** use internal testing for the first real-device
   pass; do not publish to production from a debug build.

## 3. Admin dashboard — Vercel

The dashboard lives in `admin/` (Next.js / React). It is a separate
app from the Android app and shares only the Firebase project.

1. **Vercel project** ([OWNER] — needs the Vercel account):
   - Import the GitHub repository, set **Root Directory** to `admin/`.
   - Framework preset: Next.js (or Vite/React, per `admin/`).
2. **Environment variables** (Vercel → Project → Settings →
   Environment Variables; never commit these):
   - `NEXT_PUBLIC_FIREBASE_API_KEY`
   - `NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN`
   - `NEXT_PUBLIC_FIREBASE_PROJECT_ID`
   - `NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET`
   - `NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID`
   - `NEXT_PUBLIC_FIREBASE_APP_ID`
   - Values come from Firebase Console → Project settings → Web app
     (`MLT Pathshala Admin`) — the same `firebaseConfig` object.
   - No service-account key and no Razorpay secret in Vercel env —
     privileged work goes through the Cloud Functions.
3. **Auth authorized domain:** add the Vercel domain
   (e.g. `mlt-pathshala-admin.vercel.app` and any custom domain) in
   Firebase Console → Authentication → Settings → Authorized domains.
4. Deploy: push to the connected branch (Vercel auto-deploys), or
   `vercel --prod` from `admin/`.
5. Verify: sign in as the admin user (custom claim set per
   `docs/FIREBASE_SETUP.md` step 8); admin-only screens load; a
   student account sees no admin functionality (and the rules reject
   any admin write it attempts).

## 4. Environments

| Environment | Firebase project | Razorpay | Admin URL | Android |
|---|---|---|---|---|
| Dev | dev project | Test Mode keys | `localhost:3000` / Vercel preview | debug build, debug SHA-1 |
| Production | production project | Live Mode keys | Vercel production domain | signed AAB, Play SHA-1 |

Use **separate Firebase projects** for dev and production. Never
point a production app at test keys or a dev project at live keys.
The seed script (`scripts/seed-sample-content.js`) runs only against
a dev project.

## 5. Post-deploy smoke tests

- [ ] Rules/indexes/Functions deployed without errors.
- [ ] Webhook URL registered in Razorpay; test event delivers 200.
- [ ] Admin can sign in on Vercel and manage content.
- [ ] Student can sign in (Google + Phone OTP) on a release build.
- [ ] Free-course enrollment works; paid test-mode purchase unlocks
      the course; failed payment does not.
- [ ] Daily quiz + mock test load via `getQuizQuestions`.
- [ ] Push notification arrives on a test device (FCM topic `all`).
