# Cloud Functions — MLT Pathshala

TypeScript Cloud Functions (firebase-functions v4, Node 20) for the
shared Firebase backend. Deploys with `firebase deploy --only functions`.

## Functions

| Function | Type | Who can call it | What it does |
|---|---|---|---|
| `createRazorpayOrder` | callable | signed-in student | Reads the course **price from Firestore** (never the client), creates a Razorpay order + a pending `payments` doc. Free courses enroll immediately, server-side. |
| `verifyRazorpayPayment` | callable | signed-in student | Verifies the Razorpay HMAC-SHA256 signature **and** fetches the payment from Razorpay (must be `captured`, exact amount). Only then writes the enrollment. |
| `verifyRazorpayWebhook` | HTTPS | Razorpay only | Verifies `X-Razorpay-Signature` over the raw body. Unlocks the course on `payment.captured` even if the app closed early; marks `payment.failed` on failure. Idempotent. |
| `getQuizQuestions` | callable | signed-in student | Returns max 50 shuffled published questions for one subject/chapter/topic/course, **without** correct answers or explanations. |
| `setAdminClaim` | callable | existing admin only | Grants/revokes the `admin` custom claim + mirrors `role` in `users/{uid}`. |
| `sendNotification` | callable | admin only | FCM to one user, one topic, or all (`topic: all`). |
| `onUserCreate` | auth trigger | — | Creates `users/{uid}` on first sign-up (Google or Phone). |
| `purgeExpiredEnrollments` | scheduled, daily 02:00 UTC | — | Marks past-`expiresAt` enrollments `expired` so rules stop authorising paid content. |
| `healthCheck` | HTTPS | anyone | Liveness probe, no secrets. |

## Payment flow (the rule that matters)

```
Android app --createRazorpayOrder(courseId)--> Functions
  price read from courses/{courseId} in Firestore
  Razorpay order created, pending payments/{orderId} written
Android app --Razorpay Checkout--> user pays
Android app --verifyRazorpayPayment(orderId, paymentId, signature)--> Functions
  1. HMAC-SHA256 signature check with RAZORPAY_KEY_SECRET
  2. Pending payment must belong to the caller
  3. Payment fetched from Razorpay: status == "captured", amount matches
  4. ONLY then: payments/{paymentId} = verified, enrollments/{uid}_{courseId} = active
Razorpay --webhook payment.captured--> verifyRazorpayWebhook (same unlock, idempotent)
```

A client-side "payment succeeded" flag never unlocks anything:
Firestore rules deny clients all writes to `enrollments` / `payments`.

## Secrets (never commit real values)

```bash
firebase functions:secrets:set RAZORPAY_KEY_ID
firebase functions:secrets:set RAZORPAY_KEY_SECRET
firebase functions:secrets:set RAZORPAY_WEBHOOK_SECRET
```

For local emulator work only, copy `.env.example` to `.env` and fill it
in. `.env` is git-ignored. There are no real keys in this repository.

## Develop / deploy

```bash
cd functions
npm install
npm run build          # tsc — must pass before deploy
npm run lint
firebase emulators:start --only functions,firestore,auth
firebase deploy --only functions
```

## Protected-PDF cache cleanup

There is intentionally no server function that deletes files from a
student's phone. Protected PDFs live in the Android app's app-private
storage; the app deletes its private cache on logout, on enrollment
expiry, and when the viewer closes. The server's job is to stop
*authorising* access (rules + `purgeExpiredEnrollments`); see
`docs/SECURITY.md`.
