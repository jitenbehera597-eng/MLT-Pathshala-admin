# MLT Pathshala — Admin Web Dashboard

Separate Next.js 14 (App Router + TypeScript + Tailwind) admin dashboard for **MLT Pathshala** (MLT / DMLT / BMLT). It shares the **same Firebase project** as the Android student app — same Firestore collections, same Auth, same Storage.

> No Firebase credentials are in this repo. All keys come from environment variables. Never commit `.env.local`.

## Features

- **Dashboard** — total / active students, courses, purchases, verified revenue, 6-month revenue chart, recent activity
- **Content** — subjects, chapters, PDF uploads (protected notes vs downloadable books/papers, `isProtected` toggle)
- **Questions** — MCQ CRUD, image upload, explanations, subject/chapter mapping, CSV bulk upload (sample CSV included)
- **Courses** — create/edit, price in INR paise, duration, publish/unpublish, enrolled students
- **Students** — profiles, purchased courses, payments, block/unblock
- **Payments** — verified/pending/failed/refunded transactions, revenue report, CSV export
- **Notifications** — announcements + FCM push via the `sendNotification` Cloud Function
- **Security** — every admin page checks the `admin: true` Firebase custom claim; Firestore/Storage rules in `../firebase/` enforce it server-side too. Hiding buttons is never the only protection.

## Quick start (local)

```bash
cd admin
cp .env.example .env.local   # fill with REAL keys from Firebase console:
                             # Project settings > Your apps > Web app
npm install
npm run dev                  # http://localhost:3000
npm run build                # production build check
```

## Deploy to Vercel

1. Push this repo to GitHub.
2. In Vercel: **Add New → Project → Import** the repo, set **Root Directory** to `admin`.
3. Add the same environment variables from `.env.example` (Project Settings → Environment Variables) with the real Firebase values.
4. Deploy. Every push to the default branch redeploys automatically.

## Granting admin access (one-time, server-side)

Admin sign-in is email/password + the `admin: true` custom claim. Set it with the Firebase Admin SDK from a trusted machine (never in frontend code):

```js
const admin = require("firebase-admin");
admin.initializeApp(); // with a service-account key kept private
await admin.auth().setCustomUserClaims("<USER_UID>", { admin: true });
```

Then sign out/in again (the claim is read from a fresh ID token). Student accounts without the claim are rejected at `/login`.

## Question CSV format

Header (exact): `question,optionA,optionB,optionC,optionD,correctOption,explanation,subjectId,chapterId,imageUrl,marks,negativeMarks`

- `correctOption`: `A` | `B` | `C` | `D`
- `subjectId` must be a subject document ID (see Content page)
- `explanation`, `chapterId`, `imageUrl`, `marks`, `negativeMarks` optional (marks default 1, negative default 0)
- A sample CSV is downloadable from the Questions page.

## Payments — important

A course is unlocked **only** after server-side payment verification (gateway webhook / Cloud Function writing a `verified` payment + enrolment). The dashboard only *reads* the `payments` collection; it never marks a payment verified from the client.

## Project structure

```
src/
  app/            layout, login, (admin)/{dashboard,content,questions,courses,students,payments,notifications,settings}
  components/     Sidebar, StatCard, DataTable, Modal, UploadField, Toast
  lib/            firebase.ts (env-only init), admin.ts (claim gate), types.ts (shared Firestore model), csv.ts
```
