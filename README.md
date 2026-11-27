# MLT Pathshala

A complete, production-ready educational platform for Medical Laboratory
Technology (MLT / DMLT / BMLT) students:

- **Student Android app** — native Kotlin + Jetpack Compose (`android/`)
- **Admin web dashboard** — Next.js / React, deployed on Vercel (`admin/`)
- **Shared Firebase backend** — Cloud Firestore, Firebase Auth, Firebase
  Storage, Firebase Cloud Messaging, Cloud Functions (`firebase.json`,
  `firestore.rules`, `storage.rules`, `functions/`) — this is the code in
  this folder.

> **No fake credentials.** This repository contains no Firebase API keys,
> no `google-services.json`, and no service-account key. Every secret is
> a placeholder / environment variable. Connect the real Firebase project
> by following `docs/FIREBASE_SETUP.md` — several steps need the project
> owner's approval / authorisation (see `docs/SETUP_CHECKLIST.md`).

## Architecture

```
                        ┌─────────────────────────────┐
                        │  Firebase project (ONE)     │
                        │                             │
  ┌──────────────┐      │  Auth: Google + Phone OTP   │
  │ Android app  │◄────►│  Firestore (rules enforced) │
  │ Kotlin +     │      │  Storage (rules enforced)   │
  │ Compose      │      │  FCM push notifications     │
  └──────────────┘      │  Cloud Functions (Node 20)  │
                        │   ├─ Razorpay order/verify  │
  ┌──────────────┐      │   ├─ Razorpay webhook       │
  │ Admin web    │◄────►│   ├─ admin custom claims    │
  │ Next.js on   │      │   ├─ getQuizQuestions       │
  │ Vercel       │      │   └─ onUserCreate, FCM send │
  └──────────────┘      └──────────────┬──────────────┘
                                       │ HMAC-verified webhook
                              ┌────────┴────────┐
                              │  Razorpay       │
                              │  (payments)     │
                              └─────────────────┘
```

* The Android app and the admin dashboard **never talk to each other
  directly** — they share only the Firebase project.
* The admin dashboard is **not** hosted by Firebase Hosting (there is
  no `hosting` section in `firebase.json` on purpose). It deploys on
  **Vercel**; see `docs/DEPLOYMENT.md`.
* Paid courses are unlocked **only** by Cloud Functions after Razorpay
  verifies the payment server-side. A client "payment succeeded" flag
  unlocks nothing. See `docs/SECURITY.md`.

## Tech stack

| Layer | Technology |
|---|---|
| Android app | Kotlin + Jetpack Compose, Firebase Auth / Firestore / Storage / FCM |
| Admin dashboard | Next.js / React (Vercel), Firebase Admin SDK via Cloud Functions for privileged work |
| Backend | Firebase: Auth (Google + Phone OTP), Cloud Firestore, Storage, FCM, Cloud Functions (TypeScript, Node 20) |
| Payments | Razorpay (orders + Checkout + webhook, HMAC-SHA256 verified) |
| Version control | GitHub |

## Folder map

```
mlt-pathshala/
├── README.md                    ← you are here
├── .gitignore
├── firebase.json                ← Firestore/Storage rules, Functions, indexes.
│                                  NO Firebase Hosting (admin is on Vercel).
├── firestore.rules              ← strict rules: deny-by-default, admin custom claim
├── storage.rules                ← protected/ vs downloadable/ vs course-content/
├── firestore.indexes.json       ← composite indexes (questions, attempts, …)
├── functions/                   ← TypeScript Cloud Functions
│   ├── package.json             ← firebase-functions 4, firebase-admin, razorpay
│   ├── tsconfig.json
│   ├── .env.example             ← placeholders only, never real keys
│   ├── README.md
│   └── src/index.ts             ← orders, payment verification, webhook,
│                                  admin claims, quiz delivery, FCM, triggers
├── docs/
│   ├── FIREBASE_SETUP.md        ← step-by-step Firebase project setup
│   ├── DATA_MODEL.md            ← every collection, field, type, example doc
│   ├── CSV_FORMAT.md            ← MCQ bulk-upload CSV spec + sample
│   ├── SECURITY.md              ← rules summary, payment + protected-PDF flows
│   ├── DEPLOYMENT.md            ← Android AAB (Play Console), admin (Vercel)
│   └── SETUP_CHECKLIST.md       ← manual steps needing your approval
├── scripts/
│   └── seed-sample-content.js   ← OPTIONAL seeding, needs real credentials
├── android/                     ← Student Android app (separate workstream)
└── admin/                       ← Admin web dashboard (separate workstream)
```

## Phases (1–10)

| Phase | Scope | Status |
|---|---|---|
| 1 | Project architecture + Firebase connection | ✅ This delivery (backend skeleton, rules, functions; real project connection is a manual step — see checklist) |
| 2 | Student authentication + profile | Android app — Google + Phone OTP, `onUserCreate` trigger here |
| 3 | Student Android app UI + navigation | Android app — Home / Study / Tests / Courses / Profile |
| 4 | Database structure + security rules | ✅ `docs/DATA_MODEL.md`, `firestore.rules`, `storage.rules`, `firestore.indexes.json` |
| 5 | Notes, protected PDF viewer + downloadable resources | Android app + `storage.rules` (`protected/` vs `downloadable/`) |
| 6 | MCQ + examination system | Android app + `getQuizQuestions`, `questions` collection, CSV format |
| 7 | Course marketplace + payment integration | Android app + `createRazorpayOrder` / `verifyRazorpayPayment` / webhook |
| 8 | Admin dashboard | `admin/` on Vercel, admin custom claim, `sendNotification`, `setAdminClaim` |
| 9 | Notifications, testing + optimisation | FCM topics, emulator testing, rules testing |
| 10 | Android APK/AAB build + deployment preparation | See `docs/DEPLOYMENT.md` |

## Quick setup (summary — full steps in `docs/FIREBASE_SETUP.md`)

```bash
# 1. Prerequisites: Node 20, Firebase CLI, a Firebase project (manual step)
npm install -g firebase-tools
firebase login

# 2. Point this folder at YOUR real project (never invent an id)
firebase use --add        # pick your real Firebase project

# 3. Secrets — placeholders only in this repo; set the real values:
firebase functions:secrets:set RAZORPAY_KEY_ID
firebase functions:secrets:set RAZORPAY_KEY_SECRET
firebase functions:secrets:set RAZORPAY_WEBHOOK_SECRET

# 4. Build + deploy the backend
cd functions && npm install && npm run build && cd ..
firebase deploy --only firestore:rules,firestore:indexes,storage,functions

# 5. Android: download the REAL google-services.json from the Firebase
#    Console and place it at android/app/google-services.json (git-ignored).
# 6. Admin: deploy admin/ on Vercel with the Firebase web-app config as
#    environment variables (see docs/DEPLOYMENT.md).
```

## Documentation

- `docs/FIREBASE_SETUP.md` — create the project, enable auth, Firestore,
  Storage, FCM, add the Android app + SHA-1, grant the first admin,
  deploy rules/functions, Razorpay keys.
- `docs/DATA_MODEL.md` — the canonical collection/field contract the
  Android app and admin dashboard both code against.
- `docs/CSV_FORMAT.md` — MCQ bulk-upload CSV specification.
- `docs/SECURITY.md` — what the rules enforce, the payment verification
  flow, the protected-PDF flow, and the FLAG_SECURE caveat.
- `docs/DEPLOYMENT.md` — Play Console AAB, Vercel admin, Functions.
- `docs/SETUP_CHECKLIST.md` — every manual step that needs the owner's
  approval/authorisation, as checkboxes.

## Security invariants (do not break these)

1. Never unlock a paid course from a client-side flag — only
   `verifyRazorpayPayment` / the Razorpay webhook write enrollments.
2. Never put a service-account key, Razorpay secret, or Firebase API
   key in client code or in this repo.
3. Protected PDFs: no permanent public URL, no public-device download,
   app-private storage + FLAG_SECURE viewer only (a platform
   restriction, not an absolute guarantee — see `docs/SECURITY.md`).
4. Admin power comes from the `admin` Auth custom claim, checked in
   Firestore/Storage rules **and** in every privileged Function — never
   from hiding buttons in the UI.
