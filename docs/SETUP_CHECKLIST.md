# Setup Checklist — MLT Pathshala

Manual steps that need **your approval / authorisation**. An agent
cannot complete these alone — each one needs an account, a secret, or
a decision only the project owner can provide. Work through them in
order; the detail for each step is in `docs/FIREBASE_SETUP.md` (or
`docs/DEPLOYMENT.md` where noted).

## Firebase project

- [ ] Firebase project created in the Firebase Console (name, project id noted)
- [ ] Firebase CLI installed and `firebase login` completed as the owner
- [ ] Project linked: `firebase use --add` (real project id — never invented)
- [ ] Google sign-in enabled (support email set)
- [ ] Phone sign-in enabled (test phone numbers added for testing, if used)
- [ ] Firestore created in production mode (region chosen — cannot change later)
- [ ] Cloud Storage created
- [ ] FCM available / test message sent from the Console

## Android app

- [ ] Android package name confirmed (must match `android/app/build.gradle.kts`)
- [ ] Debug SHA-1 added to the Firebase Android app
- [ ] Release/upload keystore created; release SHA-1 added
- [ ] Play App Signing SHA-1 added (from Play Console, after first AAB upload)
- [ ] Real `google-services.json` downloaded → `android/app/google-services.json` (git-ignored, never committed)
- [ ] Vercel domain added to Auth → Authorized domains (admin dashboard)

## Admin access

- [ ] First admin account created (sign in once, note the UID from Authentication → Users)
- [ ] First admin custom claim granted via Admin SDK / Console (see `FIREBASE_SETUP.md` §8) — **not** from a client
- [ ] Admin signed out and back in; admin screens verified
- [ ] Further admins to be granted only via `setAdminClaim` by an existing admin

## Payments (Razorpay)

- [ ] Razorpay account created; KYC completed
- [ ] Test Mode API Key ID + Key Secret generated
- [ ] Live Mode API Key ID + Key Secret generated (only when ready to launch)
- [ ] Secrets set: `firebase functions:secrets:set RAZORPAY_KEY_ID` / `RAZORPAY_KEY_SECRET` / `RAZORPAY_WEBHOOK_SECRET`
- [ ] Webhook created in Razorpay Dashboard with the deployed `verifyRazorpayWebhook` URL, events `payment.captured` + `payment.failed`
- [ ] Test-mode purchase tested end-to-end (order → Checkout → verified enrollment; failed payment unlocks nothing)

## Deploy

- [ ] `firebase deploy --only firestore:rules,firestore:indexes,storage,functions` succeeds
- [ ] All 9 Cloud Functions visible in the Firebase Console
- [ ] Admin dashboard deployed on Vercel with Firebase web config as environment variables (no secrets committed)
- [ ] Android signed AAB built (`./gradlew bundleRelease`); internal testing track uploaded in Play Console

## Content & launch readiness

- [ ] Sample content seeded in the **dev** project only (optional; `scripts/seed-sample-content.js`)
- [ ] Sample content deleted / replaced with real subjects, chapters, notes, questions, courses
- [ ] CSV question import tested with a small file first (`docs/CSV_FORMAT.md`)
- [ ] Security checks in `docs/SECURITY.md` §7 all pass
- [ ] Privacy policy + Play data-safety form completed (sign-in, FCM, payments disclosed)
