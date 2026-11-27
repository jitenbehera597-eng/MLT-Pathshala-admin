# Firebase Setup — MLT Pathshala

Follow these steps in order. Steps marked **[OWNER]** need the Firebase
project owner (Google account holder / billing owner) — an AI agent
cannot do them without that authorisation. Nothing here invents
credentials: every key/file comes from the Firebase Console, the
Razorpay Dashboard, or the Google Play Console.

## 0. Prerequisites

- Node.js 20 (Functions use `engines.node = 20`)
- Firebase CLI: `npm install -g firebase-tools`
- A Google account that will own the Firebase project
- GitHub repository for this project (see `README.md`)

```bash
node --version   # v20.x
firebase --version
firebase login   # [OWNER] — signs the CLI in as the project owner
```

## 1. Create the Firebase project [OWNER]

1. Go to the [Firebase Console](https://console.firebase.google.com/)
   → **Add project**.
2. Name it e.g. `mlt-pathshala`. Choose/create a Google Cloud project.
3. Enable Google Analytics if wanted (optional; not required).
4. Note the **Project ID** (e.g. `mlt-pathshala-abc12`). This is the
   only project id the apps use — never invent one.

```bash
cd mlt-pathshala
firebase use --add   # select the real project id above
```

## 2. Enable Authentication

Firebase Console → **Build → Authentication → Get started**.

1. **Sign-in method → Google → Enable.** Add a support email.
2. **Sign-in method → Phone → Enable.**
   - Phone auth uses reCAPTCHA verification in the Android app.
   - For testing, add test phone numbers + OTP codes under
     **Authentication → Settings → Phone numbers for testing** (do not
     use real student numbers for testing).
3. **Authorized domains**: for the admin dashboard, add the Vercel
   domain (e.g. `mlt-pathshala-admin.vercel.app`) under
   **Authentication → Settings → Authorized domains** (localhost is
   allowed by default for local dev).
4. Optional but recommended: enable **Email/Password** later only if a
   forgot-password flow is added — it is not used by the current
   Google + Phone design.

## 3. Create Cloud Firestore

Firebase Console → **Build → Firestore Database → Create database**.

- Start in **production mode** (rules in this repo deny by default).
- Choose a region close to your students (e.g. `asia-south1` Mumbai).
  Region cannot be changed later.
- Deploy the rules and indexes from this repo:

```bash
firebase deploy --only firestore:rules,firestore:indexes
```

Verify: Firestore → Rules shows the deployed rules; Indexes shows the
composite indexes from `firestore.indexes.json`.

## 4. Create Cloud Storage

Firebase Console → **Build → Storage → Get started**.

- Use the same region as Firestore if offered (default bucket
  `<project-id>.appspot.com`).
- Deploy the rules:

```bash
firebase deploy --only storage
```

Storage folder layout (enforced by `storage.rules`):

| Path | Contents | Who can read |
|---|---|---|
| `protected/...` | Protected notes (in-app only) | admin, or free file, or active enrollment in its `courseId` metadata |
| `downloadable/books/...`, `downloadable/papers/...` | Downloadable books / exam papers | any signed-in student |
| `question-images/...` | Question images | any signed-in student |
| `course-content/{courseId}/...` | Paid course files | admin, or active enrollment in that `courseId` |
| `profile-images/{uid}/...` | Profile photos | owner + admin |
| `course-thumbnails/...` | Course card images | any signed-in student |

## 5. Enable Cloud Messaging (FCM)

Firebase Console → **Project settings → Cloud Messaging**.

- No separate enable step is needed for FCM in most projects; the
  Android app registers its token and stores it under
  `users/{uid}/fcmTokens/{token}`.
- Admin broadcasts use the FCM topic `all` (subscribed by the Android
  app on login). Test with the Console's **Cloud Messaging → Send
  your first message** before relying on `sendNotification`.

## 6. Add the Android app + SHA-1 [OWNER]

Firebase Console → **Project settings → Your apps → Add app → Android**.

1. Android package name — use the exact package from
   `android/app/build.gradle.kts` (e.g. `com.mltpathshala.student`).
   It must match, or Auth/FCM will fail.
2. App nickname: `MLT Pathshala Student`.
3. **SHA-1**: required for Google Sign-In. Get it from the Android
   keystore (debug for dev, release/upload key for production):

   ```bash
   # debug keystore
   keytool -list -v -keystore ~/.android/debug.keystore -alias androiddebugkey -storepass android
   # release keystore — [OWNER], the release keystore password is a secret
   keytool -list -v -keystore /path/to/release.keystore -alias <alias>
   ```

   Add the SHA-1 (and SHA-256) in Project settings → Android app →
   **Add fingerprint**. For Play App Signing, also add the Play
   Console's **App signing key certificate** SHA-1.
4. Download **`google-services.json`** and place it at
   `android/app/google-services.json`. **It is git-ignored — never
   commit it, never paste its contents into chat.** The file itself is
   not a secret in the cryptographic sense, but it identifies your
   project; keep it out of the repo per `.gitignore`.

## 7. Create the web app for the admin dashboard

Firebase Console → **Project settings → Your apps → Add app → Web**
(nickname: `MLT Pathshala Admin`).

- Copy the `firebaseConfig` object into the admin dashboard's Vercel
  environment variables (see `docs/DEPLOYMENT.md`) — **never commit
  it in a source file**.
- Add the Vercel domain to Auth → Authorized domains (step 2.3).

## 8. Grant the first admin (custom claim) [OWNER]

The `admin` custom claim is what `firestore.rules`, `storage.rules`
and the Functions check. The **first** admin cannot be granted by
`setAdminClaim` (nobody is an admin yet) — bootstrap it once from a
machine with the Admin SDK / Firebase CLI. Pick **one** method:

**Method A — Firebase Console + a one-off Admin SDK script (recommended)**

```bash
# On a trusted machine only, with a service-account key downloaded
# from Project settings → Service accounts (keep it out of the repo):
export GOOGLE_APPLICATION_CREDENTIALS=/path/to/serviceAccountKey.json
node -e "
const admin = require('firebase-admin');
admin.initializeApp();
admin.auth().setCustomUserClaims('<ADMIN_UID>', { admin: true })
  .then(() => console.log('admin claim set for <ADMIN_UID>'));
"
```

Get `<ADMIN_UID>` from Authentication → Users (create the admin's
account first by signing in once with Google in the Android app or
admin dashboard, then find its UID).

**Method B — `gcloud` / Firebase CLI** — any equivalent Admin SDK call
works; the point is that it runs with a service-account credential,
never from a client.

Afterwards:

1. The new admin signs out and back in (custom claims only appear in
   the ID token after a refresh).
2. Verify: in the admin dashboard, admin-only screens load; in
   Firestore, `users/{uid}.role` is set to `admin` by
   `setAdminClaim` for later admins.
3. Further admins are granted by an existing admin via the
   `setAdminClaim` Cloud Function (admin dashboard → Student
   Management), not by repeating Method A.

> **Never** grant admin by writing `role: "admin"` in a Firestore
> document from a client, and never put an admin email/password in
> frontend code. The claim is the authority; the `role` field is a
> mirror for display only.

## 9. Razorpay keys (payments) [OWNER]

1. Create a Razorpay account and complete KYC. Use **Test Mode** keys
   until launch, then switch to Live Mode keys.
2. Razorpay Dashboard → **Settings → API Keys** → generate a Key ID
   and Key Secret.
3. Razorpay Dashboard → **Settings → Webhooks** → Add webhook:
   - URL: `https://<region>-<project-id>.cloudfunctions.net/verifyRazorpayWebhook`
     (get the exact URL from `firebase deploy --only functions` output)
   - Events: `payment.captured`, `payment.failed`
   - Note the **Webhook Secret** Razorpay shows.
4. Set them as Functions secrets (never in code, never in `.env` in
   the repo):

```bash
firebase functions:secrets:set RAZORPAY_KEY_ID
firebase functions:secrets:set RAZORPAY_KEY_SECRET
firebase functions:secrets:set RAZORPAY_WEBHOOK_SECRET
```

## 10. Deploy rules + Functions

```bash
cd functions
npm install
npm run build        # TypeScript must compile cleanly
npm run lint
cd ..
firebase deploy --only firestore:rules,firestore:indexes,storage,functions
```

Confirm in the deploy output that all 9 functions deployed, including
`verifyRazorpayWebhook`, and copy its URL into the Razorpay webhook
settings (step 9.3).

## 11. Test with the emulators (before touching production)

```bash
firebase emulators:start --only auth,firestore,functions,storage
# Emulator UI: http://localhost:4000
```

Test: Google/Phone sign-in flow (emulator Auth), a free-course
enrollment via `createRazorpayOrder`, a test-mode Razorpay payment
end-to-end, an expired enrollment losing access, and an admin-only
write being rejected for a student account.

## 12. Seed sample content (optional)

Only after steps 1–3, and only in a dev project:

```bash
export GOOGLE_APPLICATION_CREDENTIALS=/path/to/serviceAccountKey.json
export FIREBASE_PROJECT_ID=<your-real-project-id>
node scripts/seed-sample-content.js --dry-run   # check first
node scripts/seed-sample-content.js
```

See `scripts/seed-sample-content.js` — it refuses to run without real
credentials and never embeds keys.
