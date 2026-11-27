# Security — MLT Pathshala

## Threat model (what we are defending against)

- A student reading another student's profile, attempts, or payments.
- A student unlocking a paid course without paying (fake "success").
- A student bulk-downloading the question bank or a protected PDF.
- A non-admin writing catalogue content, questions, courses, or
  enrollments.
- A leaked / guessed URL giving permanent access to a protected PDF.
- A secret (service-account key, Razorpay secret) leaking into client
  code or the repo.

## 1. Firestore rules — summary (`firestore.rules`)

- **Deny by default.** The final `match /{document=**}` denies
  everything not explicitly allowed.
- **Admin = Auth custom claim `admin == true`**, checked in every
  rule (`request.auth.token.admin == true`). The `role` field in
  `users/{uid}` is a display mirror only — it grants nothing.
- **Users:** a student reads/writes only `users/{ownUid}` and can
  never set `admin` / `role` / `isAdmin` on themselves. Admins read /
  update any profile; nobody deletes a user doc from a client.
- **Catalogue** (`subjects` / `chapters` / `topics`): published items
  readable by any signed-in student; drafts admin-only; writes
  admin-only.
- **Notes / books / papers (metadata):** a protected note is readable
  only if it is free, unprotected, or the caller has an *active*
  enrollment in its `courseId` (`status == "active"` and
  `expiresAt > request.time`). Writes admin-only.
- **Questions:** single-document `get` only, published only. **`list`
  is denied for students** — see §4. Writes admin-only.
- **Attempts:** students create only their own (`userId == uid`) and
  read only their own; attempts are append-only (no client update /
  delete), so a submitted score cannot be edited.
- **Courses:** published readable by signed-in students; writes
  admin-only.
- **Enrollments / payments:** **clients have NO create/update/delete
  access at all.** Only Cloud Functions (Admin SDK, which bypasses
  rules) write them, after verified payment.
- **Notifications:** students read their own and may flip only
  `read` / `readAt`; creation is Functions-only.
- **Bookmarks / FCM tokens:** owner-only subcollections under
  `users/{uid}/`.

### Known limitation — questions list

Firestore rules **cannot enforce a result-count limit** on a list
query. That is why `list` on `/questions` is denied outright and
question delivery goes through the `getQuizQuestions` callable
(max 50, shuffled, answers stripped). A single-doc `get` is allowed
so the app can show a question during review of an attempt the user
already submitted. If a future change re-enables list access, the
bulk-dump protection is lost — do not do that without a server-side
replacement.

## 2. Storage rules — summary (`storage.rules`)

- **No public reads anywhere.** Every read requires authentication.
- `protected/…` — admin, or free file (`isFree=true` metadata), or an
  active enrollment in the file's `courseId` metadata (checked via
  `firestore.get` on `enrollments/{uid}_{courseId}`). Admin writes
  only; PDF/image only; ≤ 50 MB.
- `downloadable/…` — any signed-in student may read (these are the
  explicitly downloadable books/papers the admin chose at upload).
  Admin writes only; ≤ 100 MB.
- `question-images/…` — signed-in read, admin write, images only,
  ≤ 10 MB.
- `course-content/{courseId}/…` — read requires an active enrollment
  in the `courseId` taken from the **path** (not metadata); admin
  writes only; ≤ 500 MB.
- `profile-images/{uid}/…` — owner only (admin may read).
- `course-thumbnails/…` — signed-in read, admin write, images only.
- Anything else: denied.

Uploads must set the right custom metadata (`courseId`, `isFree`)
— objects uploaded without it fail closed (unreadable to students).

## 3. Payment verification flow (the critical one)

```
1. App calls createRazorpayOrder(courseId)
     → Function reads pricePaise from courses/{courseId} (Firestore).
       The client-supplied price is ignored — there is no client price.
     → Razorpay order created; pending payments/{orderId} (status "created").
2. App opens Razorpay Checkout with the returned orderId + public key id.
3. On Checkout success the app calls verifyRazorpayPayment with
   (razorpay_order_id, razorpay_payment_id, razorpay_signature).
     → Function checks HMAC-SHA256(orderId|paymentId) with the server secret.
     → Function checks the pending payment belongs to the caller.
     → Function fetches the payment from Razorpay: status must be
       "captured" and amount/currency must match the course price.
     → ONLY then: payments/{paymentId}.status = "verified" and
       enrollments/{uid}_{courseId} = active, expiresAt = now + durationDays.
4. Independently, Razorpay POSTs payment.captured to verifyRazorpayWebhook.
     → Function verifies X-Razorpay-Signature (HMAC-SHA256 over the raw body).
     → Same unlock, idempotently (payment id = document id, so a retry or
       a duplicate webhook cannot double-enroll).
```

Consequences:

- A forged / replayed client response fails step 3 (bad signature,
  wrong owner, not captured, wrong amount).
- If the app closes before step 3, step 4 still unlocks the course.
- Free courses (`pricePaise == 0`) enroll server-side in step 1 —
  no payment involved, no client flag.
- Refunds / chargebacks are **not** handled automatically: an admin
  must revoke the enrollment (`status: "revoked"`) after confirming
  the refund in the Razorpay Dashboard. Add a refund webhook handler
  before relying on automatic revocation.

## 4. Protected PDF flow

1. Admin uploads a note and marks it **protected** (or downloadable).
   The choice is stored in `notes/{id}.isProtected` and the file goes
   to `protected/` (or `downloadable/`).
2. The Android app reads the note's Firestore metadata doc (gated by
   §1) and requests the file from Storage (gated by §2).
3. The app downloads it **only into app-private storage**
   (`context.filesDir` / cache dir — never `Downloads/` or any public
   directory), opens it in its in-app PDF viewer with
   `FLAG_SECURE` set on the viewer Activity, and offers **no download
   button** for protected notes.
4. On logout, on enrollment expiry, and when the viewer closes, the
   app deletes its private cached copy. (There is no server function
   for this — a server cannot delete files from a phone; see
   `functions/README.md`.)
5. URLs are short-lived download URLs obtained per authorised request,
   never permanent public links, and never stored in Firestore.

### FLAG_SECURE caveat (read this)

`FLAG_SECURE` blocks screenshots and screen recording **by the
Android OS for that window**, where the device/OS supports it. It is
a platform restriction, **not an absolute guarantee**: it cannot stop
an external camera pointed at the screen, a rooted device, or a
modified OS. Do not promise students or content owners that protected
notes "cannot be copied" — say they are "protected in-app with
screenshot/screen-recording blocking where the platform supports it".

## 5. Secrets — what goes where

| Secret | Where it lives | Where it NEVER lives |
|---|---|---|
| Razorpay Key Secret / Webhook Secret | Firebase Functions secrets (`firebase functions:secrets:set …`) | client code, repo, `.env` in git |
| Razorpay Key ID (public) | Returned by `createRazorpayOrder` per request | hard-coded in the app if avoidable |
| Service-account key | Owner's machine only, for first-admin bootstrap + optional seed script | repo, client, Vercel env, chat |
| `google-services.json` | `android/app/` (git-ignored) | repo |
| Firebase web config (admin) | Vercel environment variables | committed source |
| Admin power | Auth custom claim `admin` | a Firestore field, an email list in code, a hidden button |

## 6. What the admin dashboard must NOT do

- Never decide "is admin" from a Firestore field or from hiding UI —
  the dashboard calls `setAdminClaim` / `sendNotification` (which
  re-check the claim server-side) and relies on the rules above.
- Never write `enrollments` / `payments` directly from the browser —
  those writes are denied by the rules anyway; use the Functions.
- Never mint custom tokens or use the Admin SDK in browser code.

## 7. Testing security before launch

- [ ] Student A cannot read student B's `users`, `attempts`, or `payments` doc.
- [ ] Student cannot create/update an `enrollments` or `payments` doc (rules deny; verify in the Emulator / Console).
- [ ] Unpublished course/subject/note is invisible to students, visible to admin.
- [ ] Expired enrollment loses access to `course-content/` and protected notes (run `purgeExpiredEnrollments` or wait for expiry).
- [ ] `list` on `/questions` fails for a student; `getQuizQuestions` returns ≤ 50 without answers.
- [ ] A tampered Razorpay signature is rejected by `verifyRazorpayPayment`.
- [ ] A webhook POST with a wrong signature is rejected (400).
- [ ] Protected note does not appear in public device storage; viewer has FLAG_SECURE.
- [ ] First admin was granted via Admin SDK / Console, not from a client.
