# Data Model — MLT Pathshala

Canonical Firestore contract for the Android app (`android/`) and the
admin dashboard (`admin/`). Both code against these collection and
field names exactly. Types use Firestore types: `string`, `number`
(price in **paise**, integer), `boolean`, `Timestamp`, `string[]`,
`map`. `id` is the document id, repeated inside the document for
client convenience.

**Conventions**
- `published: boolean` — `false`/missing = draft, visible to admins only.
- `createdAt` / `updatedAt`: server `Timestamp`s.
- Money is always integer **paise** (`pricePaise`); `price` (rupees) is
  a display convenience only — the Functions use `pricePaise`.
- **Enrollment id is deterministic: `enrollments/{userId}_{courseId}`.**
  Firestore + Storage rules, and the Functions, all depend on this.
- No collection stores a payment secret, a password, or a permanent
  public URL for a protected file.

## users/{uid}

One per student. Created by the `onUserCreate` Auth trigger; the
student completes the profile afterwards (owner-only update; `role` /
`admin` fields cannot be set by the client — see `firestore.rules`).

| Field | Type | Notes |
|---|---|---|
| `uid` | string | == document id == Auth uid |
| `name` | string | display name |
| `email` | string | may be empty for phone-only users |
| `phoneNumber` | string | E.164, e.g. `+919876543210` |
| `photoUrl` | string | profile image (Storage `profile-images/{uid}/…`) |
| `role` | string | `"student"` (default) / `"admin"` — display mirror only; authority is the Auth custom claim `admin` |
| `isActive` | boolean | admin can suspend access (`false`) |
| `createdAt`, `updatedAt`, `lastActiveAt` | Timestamp | |

Subcollections: `users/{uid}/bookmarks/{questionId}`,
`users/{uid}/fcmTokens/{token}` (token id == FCM token).

### users/{uid}/bookmarks/{questionId}

| Field | Type | Notes |
|---|---|---|
| `questionId` | string | |
| `subjectId`, `chapterId` | string | for filtering |
| `createdAt` | Timestamp | |

## subjects/{subjectId}

| Field | Type | Notes |
|---|---|---|
| `title` | string | e.g. `Haematology` |
| `description` | string | |
| `icon` | string | icon key used by the app |
| `order` | number | sort order |
| `published` | boolean | |

Nested: `subjects/{subjectId}/chapters/{chapterId}/topics/{topicId}`
(flat `chapters` / `topics` top-level collections use the same fields
and are covered by the same rules).

### chapters/{chapterId}

| Field | Type | Notes |
|---|---|---|
| `subjectId` | string | parent subject |
| `title` | string | e.g. `Complete Blood Count` |
| `order` | number | |
| `published` | boolean | |

### topics/{topicId}

| Field | Type | Notes |
|---|---|---|
| `subjectId`, `chapterId` | string | parents |
| `title` | string | |
| `order` | number | |
| `published` | boolean | |

## notes/{noteId} — protected notes (metadata only)

The PDF bytes live in Storage at `storagePath`. The Firestore doc is
metadata; a client must never construct a Storage path itself for a
protected file it has not been given via this doc.

| Field | Type | Notes |
|---|---|---|
| `title` | string | |
| `subjectId`, `chapterId`, `topicId` | string | `topicId` may be `""` |
| `courseId` | string | `""` if not tied to a course; gates access when set |
| `storagePath` | string | e.g. `protected/haematology/cbc-notes.pdf` |
| `isProtected` | boolean | `true` → in-app only, no download (default `true`) |
| `isFree` | boolean | `true` → readable without enrollment |
| `fileSizeBytes` | number | |
| `pageCount` | number | optional |
| `published` | boolean | |

## books/{bookId} — downloadable books (metadata only)

Same fields as `notes`, with `isProtected: false` and `storagePath`
under `downloadable/books/…`.

## papers/{paperId} — downloadable exam papers (metadata only)

Same fields as `books`, plus:

| Field | Type | Notes |
|---|---|---|
| `year` | number | exam year, e.g. `2024` |
| `examName` | string | e.g. `DMLT Final — Paper I` |
| `storagePath` | string | under `downloadable/papers/…` |

## questions/{questionId}

| Field | Type | Notes |
|---|---|---|
| `questionText` | string | |
| `options` | string[] | 4 options, in display order |
| `correctAnswerIndex` | number | 0-based index into `options` |
| `explanation` | string | shown after submission / in review |
| `questionImagePath` | string | Storage path, e.g. `question-images/{id}/fig.png`; `""` if none |
| `questionImageUrl` | string | short-lived download URL resolved at serve time, if used; never a permanent public URL |
| `subjectId`, `chapterId`, `topicId`, `courseId` | string | scope; `courseId` for course tests |
| `questionType` | string | `"mcq"` / `"image-mcq"` / `"previous-year"` |
| `marks` | number | default `1` |
| `negativeMarks` | number | default `0` (per-question negative marking) |
| `published` | boolean | |
| `source` | string | e.g. `"csv-upload"` / `"manual"` |

> **Delivery rule:** clients must NOT list `/questions`. Tests are
> served by the `getQuizQuestions` callable (max 50, shuffled, answers
> stripped). Single-doc reads are allowed for review of attempted
> questions only.

## attempts/{attemptId}

Append-only for students (no client update/delete). One per test
submission.

| Field | Type | Notes |
|---|---|---|
| `userId` | string | owner |
| `subjectId`, `chapterId`, `courseId`, `topicId` | string | scope of the test |
| `testType` | string | `"daily-quiz"` / `"mock-test"` / `"chapter-test"` / `"previous-year"` |
| `questionIds` | string[] | questions served |
| `answers` | map | `{ questionId: selectedOptionIndex }` |
| `score` | number | computed client-side for display; authoritative scoring is recomputed server-side from `answers` if disputed |
| `totalMarks` | number | |
| `correctCount`, `wrongCount`, `skippedCount` | number | |
| `timeTakenSeconds` | number | |
| `createdAt` | Timestamp | submitted time (used for score history) |

## courses/{courseId}

| Field | Type | Notes |
|---|---|---|
| `title` | string | |
| `description` | string | |
| `category` | string | e.g. `Haematology`, `Microbiology` |
| `thumbnailPath` | string | Storage `course-thumbnails/…` |
| `pricePaise` | number | integer paise; `0` = free |
| `price` | number | rupees, display only |
| `currency` | string | `"INR"` |
| `durationDays` | number | access length; `0` = lifetime |
| `syllabus` | map[] | `[{ title, description, order }]` or `string[]` |
| `published` | boolean | `false` = draft / unpublished |
| `announcement` | string | latest course announcement (optional) |
| `createdAt`, `updatedAt` | Timestamp | |

## enrollments/{userId}_{courseId}

Written **only** by Cloud Functions after verified payment (clients
have no write access). Id is `{userId}_{courseId}`.

| Field | Type | Notes |
|---|---|---|
| `userId`, `courseId` | string | |
| `status` | string | `"active"` / `"expired"` / `"revoked"` |
| `paymentId` | string | Razorpay payment id (or `free_…` for free courses) |
| `razorpayOrderId` | string | |
| `enrolledAt` | Timestamp | |
| `expiresAt` | Timestamp | `now + durationDays`; `2099-01-01` for lifetime |
| `createdAt`, `updatedAt` | Timestamp | |

## payments/{paymentId}

Written **only** by Cloud Functions. Doc id is the Razorpay
**order id** while pending, then the Razorpay **payment id** for the
verified record (see `functions/src/index.ts`).

| Field | Type | Notes |
|---|---|---|
| `userId`, `courseId` | string | |
| `razorpayOrderId` | string | |
| `razorpayPaymentId` | string \| null | `null` while pending |
| `amountPaise` | number | amount actually charged |
| `currency` | string | `"INR"` |
| `method` | string \| null | e.g. `upi`, `card` (from Razorpay) |
| `status` | string | `"created"` → `"verified"` / `"failed"` |
| `verifiedAt` | Timestamp | set on verification |
| `createdAt`, `updatedAt` | Timestamp | |

## announcements/{announcementId}

| Field | Type | Notes |
|---|---|---|
| `title`, `body` | string | |
| `courseId` | string | `""` = global announcement |
| `published` | boolean | |
| `createdAt`, `updatedAt` | Timestamp | |

## notifications/{notificationId}

Written by the `sendNotification` Function (single-user sends only).

| Field | Type | Notes |
|---|---|---|
| `userId` | string | recipient |
| `title`, `body` | string | |
| `data` | map | optional deep-link payload |
| `read` | boolean | student may flip this (only this field) |
| `readAt` | Timestamp | optional |
| `sentAt`, `createdAt` | Timestamp | |

## adminConfig/{docId} · auditLogs/{logId}

Admin-only operational collections. `adminConfig` holds
server-controlled settings (e.g. maintenance flags). `auditLogs`
records privileged actions written by Functions / Admin SDK; clients
cannot write either collection.
