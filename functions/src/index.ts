/**
 * MLT Pathshala — Cloud Functions (TypeScript, firebase-functions v4)
 * =====================================================================
 * SECURITY — READ FIRST:
 *  - A paid course is NEVER unlocked because a client says "payment
 *    succeeded". Enrollment is written ONLY here, on the server, after
 *    Razorpay itself confirms the payment (signature verification in
 *    verifyRazorpayPayment, and independently in the webhook handler).
 *  - Prices are NEVER trusted from the client. createRazorpayOrder reads
 *    the price from the Firestore `courses` document.
 *  - No service-account key, Razorpay secret, or API key is in this code.
 *    Secrets come from Firebase Functions secrets / environment variables
 *    (see functions/.env.example and docs/FIREBASE_SETUP.md).
 *  - Firestore rules deny clients create/update on `enrollments` and
 *    `payments`; only the Admin SDK used here can write them.
 *
 * Functions exported:
 *  - createRazorpayOrder      (callable)  create a Razorpay order + pending payment
 *  - verifyRazorpayPayment    (callable)  verify signature, unlock enrollment
 *  - verifyRazorpayWebhook    (HTTPS)     Razorpay webhook, HMAC-SHA256 verified
 *  - getQuizQuestions         (callable)  limited, shuffled questions (no bulk dump)
 *  - setAdminClaim            (callable)  admin-only: grant/revoke admin custom claim
 *  - sendNotification         (callable)  admin-only: FCM to a user / topic / all
 *  - onUserCreate             (auth)      create users/{uid} profile document
 *  - purgeExpiredEnrollments  (scheduled) daily: mark expired enrollments
 *  - healthCheck              (HTTPS)     liveness endpoint (no secrets)
 *
 * NOTE on protected-PDF cache cleanup: there is deliberately NO server
 * function that deletes files from a student's device. Protected PDFs
 * live in the Android app's *app-private* storage and the app itself must
 * delete its private cache on logout, on enrollment expiry, and when the
 * viewer closes (see docs/SECURITY.md). The server's job is to stop
 * *authorising* access (rules + expired enrollments); the client enforces
 * the local handling. purgeExpiredEnrollments below flips expired
 * enrollments to status "expired" so Storage/Firestore rules stop
 * authorising them.
 */

import * as crypto from "crypto";
import * as functions from "firebase-functions";
import * as admin from "firebase-admin";
import Razorpay from "razorpay";
import cors from "cors";

admin.initializeApp();
const db = admin.firestore();
const auth = admin.auth();
const messaging = admin.messaging();
const corsHandler = cors({ origin: true });

// ---------------------------------------------------------------------------
// Config / secrets — placeholders only. Set via:
//   firebase functions:secrets:set RAZORPAY_KEY_ID
//   firebase functions:secrets:set RAZORPAY_KEY_SECRET
//   firebase functions:secrets:set RAZORPAY_WEBHOOK_SECRET
// or (local emulator) a .env file copied from .env.example.
// functions.config() is the legacy fallback for projects already using it.
// ---------------------------------------------------------------------------
function razorpayConfig(): { keyId: string; keySecret: string } {
  const cfg = functions.config() as {
    razorpay?: { key_id?: string; key_secret?: string };
  };
  const keyId =
    process.env.RAZORPAY_KEY_ID || cfg.razorpay?.key_id || "";
  const keySecret =
    process.env.RAZORPAY_KEY_SECRET || cfg.razorpay?.key_secret || "";
  return { keyId, keySecret };
}

function webhookSecret(): string {
  const cfg = functions.config() as {
    razorpay?: { webhook_secret?: string };
  };
  return (
    process.env.RAZORPAY_WEBHOOK_SECRET ||
    cfg.razorpay?.webhook_secret ||
    ""
  );
}

function razorpayClient(): Razorpay {
  const { keyId, keySecret } = razorpayConfig();
  if (!keyId || !keySecret) {
    throw new functions.https.HttpsError(
      "failed-precondition",
      "Razorpay is not configured on the server. " +
        "Set RAZORPAY_KEY_ID / RAZORPAY_KEY_SECRET as Functions secrets."
    );
  }
  return new Razorpay({ key_id: keyId, key_secret: keySecret });
}

function requireAuth(
  context: functions.https.CallableContext
): string {
  if (!context.auth) {
    throw new functions.https.HttpsError(
      "unauthenticated",
      "Sign in to use this function."
    );
  }
  return context.auth.uid;
}

function requireAdmin(context: functions.https.CallableContext): string {
  const uid = requireAuth(context);
  if (context.auth?.token.admin !== true) {
    throw new functions.https.HttpsError(
      "permission-denied",
      "Admin access required."
    );
  }
  return uid;
}

const LIFETIME_EXPIRY = admin.firestore.Timestamp.fromDate(
  new Date("2099-01-01T00:00:00Z")
);

function expiryFor(durationDays: number): admin.firestore.Timestamp {
  if (!durationDays || durationDays <= 0) return LIFETIME_EXPIRY; // lifetime
  const d = new Date();
  d.setDate(d.getDate() + durationDays);
  return admin.firestore.Timestamp.fromDate(d);
}

/**
 * Shared, idempotent unlock step. Called ONLY after a payment has been
 * verified by Razorpay (callable signature check or webhook HMAC check).
 * Uses the Razorpay payment id as the payments document id so a retry /
 * a duplicate webhook cannot create a second enrollment or double-charge
 * the student's access. Runs in a Firestore transaction.
 */
async function grantEnrollmentForVerifiedPayment(opts: {
  userId: string;
  courseId: string;
  razorpayOrderId: string;
  razorpayPaymentId: string;
  amountPaise: number;
  currency: string;
  method?: string | null;
}): Promise<{ enrollmentId: string; expiresAt: admin.firestore.Timestamp }> {
  const { userId, courseId, razorpayOrderId, razorpayPaymentId } = opts;
  const enrollmentId = `${userId}_${courseId}`;
  const paymentRef = db.collection("payments").doc(razorpayPaymentId);
  const enrollmentRef = db.collection("enrollments").doc(enrollmentId);

  const result = await db.runTransaction(async (tx) => {
    const courseSnap = await tx.get(db.collection("courses").doc(courseId));
    if (!courseSnap.exists) {
      throw new functions.https.HttpsError("not-found", "Course not found.");
    }
    const course = courseSnap.data() as {
      published?: boolean;
      durationDays?: number;
      title?: string;
    };
    const expiresAt = expiryFor(course.durationDays ?? 0);
    const now = admin.firestore.FieldValue.serverTimestamp();

    // Idempotency: if this Razorpay payment was already processed, do
    // not write a second enrollment — just return the existing one.
    const existingPayment = await tx.get(paymentRef);
    if (existingPayment.exists) {
      const existing = existingPayment.data() as { status?: string };
      if (existing.status === "verified") {
        const enr = await tx.get(enrollmentRef);
        return {
          enrollmentId,
          expiresAt:
            (enr.data()?.expiresAt as admin.firestore.Timestamp) ?? expiresAt,
          alreadyProcessed: true,
        };
      }
    }

    tx.set(
      paymentRef,
      {
        userId,
        courseId,
        razorpayOrderId,
        razorpayPaymentId,
        amountPaise: opts.amountPaise,
        currency: opts.currency,
        method: opts.method ?? null,
        status: "verified",
        verifiedAt: now,
        createdAt: now,
        updatedAt: now,
      },
      { merge: true }
    );
    tx.set(
      enrollmentRef,
      {
        userId,
        courseId,
        status: "active",
        paymentId: razorpayPaymentId,
        razorpayOrderId,
        enrolledAt: now,
        expiresAt,
        createdAt: now,
        updatedAt: now,
      },
      { merge: true }
    );
    return { enrollmentId, expiresAt, alreadyProcessed: false };
  });

  // Best-effort: also mark the user's profile as having a purchase.
  // Failure here must not fail the purchase itself.
  await db
    .collection("users")
    .doc(userId)
    .set(
      { updatedAt: admin.firestore.FieldValue.serverTimestamp() },
      { merge: true }
    )
    .catch((e) => functions.logger.warn("profile touch failed", e));

  return {
    enrollmentId: result.enrollmentId,
    expiresAt: result.expiresAt,
  };
}

// ---------------------------------------------------------------------------
// 1. createRazorpayOrder — callable, authenticated
//    Input:  { courseId: string }
//    The PRICE is read from Firestore, never from the client. A free
//    course (pricePaise == 0) is enrolled directly — no Razorpay order.
//    Output: { orderId, amountPaise, currency, keyId, paymentId }
//    `keyId` is the PUBLIC Razorpay key id only — the secret never leaves
//    the server. The client uses it with Razorpay Checkout, then calls
//    verifyRazorpayPayment with the Checkout response.
// ---------------------------------------------------------------------------
export const createRazorpayOrder = functions.https.onCall(
  async (data: { courseId?: string }, context) => {
    const userId = requireAuth(context);
    const courseId = data?.courseId;
    if (!courseId || typeof courseId !== "string") {
      throw new functions.https.HttpsError(
        "invalid-argument",
        "courseId is required."
      );
    }

    const courseSnap = await db.collection("courses").doc(courseId).get();
    if (!courseSnap.exists) {
      throw new functions.https.HttpsError("not-found", "Course not found.");
    }
    const course = courseSnap.data() as {
      published?: boolean;
      pricePaise?: number;
      price?: number; // rupees, legacy/alternate field — paise wins
      currency?: string;
      durationDays?: number;
      title?: string;
    };
    if (course.published !== true) {
      throw new functions.https.HttpsError(
        "failed-precondition",
        "This course is not published."
      );
    }
    const amountPaise =
      typeof course.pricePaise === "number"
        ? course.pricePaise
        : Math.round((course.price ?? 0) * 100);
    const currency = course.currency ?? "INR";

    // Already enrolled and still active? Do not sell it twice.
    const enrollmentSnap = await db
      .collection("enrollments")
      .doc(`${userId}_${courseId}`)
      .get();
    if (
      enrollmentSnap.exists &&
      enrollmentSnap.data()?.status === "active" &&
      (enrollmentSnap.data()?.expiresAt as admin.firestore.Timestamp)?.toMillis() >
        Date.now()
    ) {
      throw new functions.https.HttpsError(
        "already-exists",
        "You are already enrolled in this course."
      );
    }

    // Free course: enroll immediately, server-side, no payment involved.
    if (amountPaise <= 0) {
      const { enrollmentId, expiresAt } =
        await grantEnrollmentForVerifiedPayment({
          userId,
          courseId,
          razorpayOrderId: `free_${courseId}`,
          razorpayPaymentId: `free_${userId}_${courseId}`,
          amountPaise: 0,
          currency,
          method: "free",
        });
      return {
        free: true,
        enrollmentId,
        expiresAt: expiresAt.toDate().toISOString(),
      };
    }

    const rzp = razorpayClient();
    const receipt = `mlt_${userId.slice(0, 8)}_${Date.now()}`.slice(0, 40);
    const order = await rzp.orders.create({
      amount: amountPaise,
      currency,
      receipt,
      notes: { courseId, userId },
    });

    // Pending payment record (status "created") — written by the server,
    // flipped to "verified" ONLY by verifyRazorpayPayment / the webhook.
    await db
      .collection("payments")
      .doc(order.id)
      .set({
        userId,
        courseId,
        razorpayOrderId: order.id,
        razorpayPaymentId: null,
        amountPaise,
        currency,
        status: "created",
        createdAt: admin.firestore.FieldValue.serverTimestamp(),
        updatedAt: admin.firestore.FieldValue.serverTimestamp(),
      });

    return {
      free: false,
      orderId: order.id,
      amountPaise,
      currency,
      keyId: razorpayConfig().keyId, // public key id only
      paymentId: order.id, // pending payment doc id (the Razorpay order id)
    };
  }
);

// ---------------------------------------------------------------------------
// 2. verifyRazorpayPayment — callable, authenticated
//    Input:  { razorpay_order_id, razorpay_payment_id, razorpay_signature }
//    Verifies the HMAC-SHA256 signature server-side with the Razorpay
//    secret, then ALSO fetches the payment from Razorpay and checks
//    amount + status == "captured" before unlocking anything. Only then
//    is the enrollment written. A forged client response cannot pass this.
// ---------------------------------------------------------------------------
export const verifyRazorpayPayment = functions.https.onCall(
  async (
    data: {
      razorpay_order_id?: string;
      razorpay_payment_id?: string;
      razorpay_signature?: string;
    },
    context
  ) => {
    const userId = requireAuth(context);
    const { razorpay_order_id, razorpay_payment_id, razorpay_signature } =
      data ?? {};
    if (!razorpay_order_id || !razorpay_payment_id || !razorpay_signature) {
      throw new functions.https.HttpsError(
        "invalid-argument",
        "razorpay_order_id, razorpay_payment_id and razorpay_signature are required."
      );
    }

    // 2a. HMAC-SHA256 signature check (Razorpay's documented scheme).
    const { keySecret } = razorpayConfig();
    if (!keySecret) {
      throw new functions.https.HttpsError(
        "failed-precondition",
        "Razorpay is not configured on the server."
      );
    }
    const expected = crypto
      .createHmac("sha256", keySecret)
      .update(`${razorpay_order_id}|${razorpay_payment_id}`)
      .digest("hex");
    if (
      !crypto.timingSafeEqual(
        Buffer.from(expected),
        Buffer.from(razorpay_signature)
      )
    ) {
      functions.logger.warn("Payment signature mismatch", {
        orderId: razorpay_order_id,
        userId,
      });
      throw new functions.https.HttpsError(
        "permission-denied",
        "Payment signature verification failed."
      );
    }

    // 2b. The pending payment must belong to this user (created by
    // createRazorpayOrder). This stops one user verifying another's order.
    const pendingSnap = await db
      .collection("payments")
      .doc(razorpay_order_id)
      .get();
    if (!pendingSnap.exists || pendingSnap.data()?.userId !== userId) {
      throw new functions.https.HttpsError(
        "not-found",
        "No pending payment found for this order."
      );
    }
    const pending = pendingSnap.data() as {
      courseId: string;
      amountPaise: number;
      currency: string;
    };

    // 2c. Independent confirmation from Razorpay: fetch the payment and
    // require status "captured" and the exact amount we charged.
    const rzp = razorpayClient();
    const payment = await rzp.payments.fetch(razorpay_payment_id);
    if (payment.status !== "captured") {
      throw new functions.https.HttpsError(
        "failed-precondition",
        `Payment is not captured (status: ${payment.status}).`
      );
    }
    if (
      payment.amount !== pending.amountPaise ||
      payment.currency !== pending.currency
    ) {
      functions.logger.error("Payment amount/currency mismatch", {
        orderId: razorpay_order_id,
        expected: pending.amountPaise,
        got: payment.amount,
      });
      throw new functions.https.HttpsError(
        "failed-precondition",
        "Payment amount does not match the course price."
      );
    }

    // 2d. ONLY now unlock the course.
    const { enrollmentId, expiresAt } =
      await grantEnrollmentForVerifiedPayment({
        userId,
        courseId: pending.courseId,
        razorpayOrderId: razorpay_order_id,
        razorpayPaymentId: razorpay_payment_id,
        amountPaise: pending.amountPaise,
        currency: pending.currency,
        method: (payment as { method?: string }).method ?? null,
      });
    return {
      verified: true,
      enrollmentId,
      courseId: pending.courseId,
      expiresAt: expiresAt.toDate().toISOString(),
    };
  }
);

// ---------------------------------------------------------------------------
// 3. verifyRazorpayWebhook — HTTPS webhook (Razorpay -> this endpoint)
//    URL after deploy: https://<region>-<project>.cloudfunctions.net/
//                       verifyRazorpayWebhook
//    Configure this URL in the Razorpay Dashboard (Settings > Webhooks)
//    with events payment.captured and payment.failed, and set
//    RAZORPAY_WEBHOOK_SECRET to the secret Razorpay shows there.
//    Verifies the X-Razorpay-Signature HMAC-SHA256 over the RAW body.
//    This is the second, independent unlock path: even if the student's
//    app closes before verifyRazorpayPayment runs, a captured payment
//    still unlocks the course via the webhook. Idempotent via
//    grantEnrollmentForVerifiedPayment (payment id = doc id).
// ---------------------------------------------------------------------------
export const verifyRazorpayWebhook = functions.https.onRequest(
  async (req, res) => {
    if (req.method !== "POST") {
      res.status(405).send("Method not allowed");
      return;
    }
    const signature = req.get("X-Razorpay-Signature") ?? "";
    const secret = webhookSecret();
    if (!secret) {
      functions.logger.error("RAZORPAY_WEBHOOK_SECRET is not configured.");
      res.status(500).send("Webhook secret not configured");
      return;
    }
    // req.rawBody is the exact bytes Razorpay signed. Never verify
    // against a re-serialised JSON body.
    const rawBody: Buffer = (req as unknown as { rawBody: Buffer }).rawBody;
    const expected = crypto
      .createHmac("sha256", secret)
      .update(rawBody)
      .digest("hex");
    if (
      !signature ||
      !crypto.timingSafeEqual(
        Buffer.from(expected),
        Buffer.from(signature)
      )
    ) {
      functions.logger.warn("Webhook signature mismatch.");
      res.status(400).send("Invalid signature");
      return;
    }

    const event = req.body as {
      event?: string;
      payload?: {
        payment?: {
          entity?: {
            id?: string;
            order_id?: string;
            amount?: number;
            currency?: string;
            method?: string;
            status?: string;
            notes?: { courseId?: string; userId?: string };
          };
        };
      };
    };

    try {
      if (event.event === "payment.captured") {
        const p = event.payload?.payment?.entity;
        const userId = p?.notes?.userId;
        const courseId = p?.notes?.courseId;
        if (p?.id && p?.order_id && userId && courseId) {
          await grantEnrollmentForVerifiedPayment({
            userId,
            courseId,
            razorpayOrderId: p.order_id,
            razorpayPaymentId: p.id,
            amountPaise: p.amount ?? 0,
            currency: p.currency ?? "INR",
            method: p.method ?? null,
          });
          functions.logger.info("Webhook unlocked enrollment", {
            userId,
            courseId,
            paymentId: p.id,
          });
        } else {
          functions.logger.warn(
            "payment.captured webhook missing userId/courseId notes",
            { paymentId: p?.id }
          );
        }
      } else if (event.event === "payment.failed") {
        const p = event.payload?.payment?.entity;
        if (p?.order_id) {
          await db
            .collection("payments")
            .doc(p.order_id)
            .set(
              {
                status: "failed",
                razorpayPaymentId: p.id ?? null,
                updatedAt: admin.firestore.FieldValue.serverTimestamp(),
              },
              { merge: true }
            );
        }
      }
      // All other events: acknowledge, no action.
      res.status(200).json({ received: true });
    } catch (e) {
      functions.logger.error("Webhook processing failed", e);
      // Return 200 only for verified events we have handled; a 500 makes
      // Razorpay retry, which is safe because grant is idempotent.
      res.status(500).send("Processing failed");
    }
  }
);

// ---------------------------------------------------------------------------
// 4. getQuizQuestions — callable, authenticated
//    Input:  { subjectId?, chapterId?, courseId?, topicId?, limit? }
//    Returns at most `limit` (default 20, max 50) published questions for
//    exactly one scope, shuffled server-side, WITHOUT the correct answer
//    or explanation. Answers/explanations are returned only by the
//    review step after the attempt is submitted (the client must submit
//    the attempt, then read the single questions by id for review).
//    This is what stops a bulk dump of the question bank: Firestore
//    rules deny list queries on /questions (see firestore.rules).
// ---------------------------------------------------------------------------
export const getQuizQuestions = functions.https.onCall(
  async (
    data: {
      subjectId?: string;
      chapterId?: string;
      courseId?: string;
      topicId?: string;
      limit?: number;
    },
    context
  ) => {
    requireAuth(context);
    const limit = Math.min(Math.max(data?.limit ?? 20, 1), 50);
    let query: admin.firestore.Query = db
      .collection("questions")
      .where("published", "==", true);
    if (data?.chapterId) query = query.where("chapterId", "==", data.chapterId);
    else if (data?.topicId) query = query.where("topicId", "==", data.topicId);
    else if (data?.subjectId) query = query.where("subjectId", "==", data.subjectId);
    else if (data?.courseId) query = query.where("courseId", "==", data.courseId);
    else {
      throw new functions.https.HttpsError(
        "invalid-argument",
        "Provide one of subjectId, chapterId, topicId or courseId."
      );
    }

    const snap = await query.limit(200).get();
    const shuffled = snap.docs
      .map((d) => d.data())
      .sort(() => Math.random() - 0.5)
      .slice(0, limit);
    return {
      questions: shuffled.map((q) => ({
        id: q.id,
        questionText: q.questionText ?? "",
        questionImageUrl: q.questionImageUrl ?? null,
        questionImagePath: q.questionImagePath ?? null,
        options: q.options ?? [],
        subjectId: q.subjectId ?? null,
        chapterId: q.chapterId ?? null,
        topicId: q.topicId ?? null,
        marks: q.marks ?? 1,
        negativeMarks: q.negativeMarks ?? 0,
        // correctAnswer / explanation deliberately omitted.
      })),
    };
  }
);

// ---------------------------------------------------------------------------
// 5. setAdminClaim — callable, admin-only (with console bootstrap)
//    Input:  { uid: string, admin: boolean }
//    Sets the Auth custom claim AND mirrors it in users/{uid}.role so the
//    admin dashboard can list admins. The FIRST admin cannot be created
//    by this function (nobody is an admin yet) — bootstrap it from the
//    Firebase Console / Admin SDK as documented in docs/FIREBASE_SETUP.md
//    ("Grant the first admin"). After that, existing admins manage the rest.
// ---------------------------------------------------------------------------
export const setAdminClaim = functions.https.onCall(
  async (data: { uid?: string; admin?: boolean }, context) => {
    requireAdmin(context);
    const { uid, admin: makeAdmin } = data ?? {};
    if (!uid || typeof makeAdmin !== "boolean") {
      throw new functions.https.HttpsError(
        "invalid-argument",
        "uid and admin (boolean) are required."
      );
    }
    if (uid === context.auth?.uid && makeAdmin === false) {
      throw new functions.https.HttpsError(
        "failed-precondition",
        "An admin cannot revoke their own admin claim."
      );
    }
    await auth.setCustomUserClaims(uid, { admin: makeAdmin });
    await db
      .collection("users")
      .doc(uid)
      .set(
        {
          role: makeAdmin ? "admin" : "student",
          updatedAt: admin.firestore.FieldValue.serverTimestamp(),
        },
        { merge: true }
      );
    // The target user must sign out and back in (or refresh their ID
    // token) before the new claim appears in request.auth.token.
    return { uid, admin: makeAdmin };
  }
);

// ---------------------------------------------------------------------------
// 6. sendNotification — callable, admin-only
//    Input: { title, body, userId? | topic? | toAll?: boolean, data? }
//    Exactly one target: a single userId, an FCM topic, or all users
//    (topic "all"). Sends via FCM and writes a matching document to
//    /notifications for the in-app inbox (only for the single-user case;
//    topic/all broadcasts are not fanned out into per-user docs).
// ---------------------------------------------------------------------------
export const sendNotification = functions.https.onCall(
  async (
    data: {
      title?: string;
      body?: string;
      userId?: string;
      topic?: string;
      toAll?: boolean;
      data?: Record<string, string>;
    },
    context
  ) => {
    requireAdmin(context);
    const { title, body, userId, topic, toAll } = data ?? {};
    if (!title || !body) {
      throw new functions.https.HttpsError(
        "invalid-argument",
        "title and body are required."
      );
    }
    const targets = [userId, topic, toAll].filter(Boolean).length;
    if (targets !== 1) {
      throw new functions.https.HttpsError(
        "invalid-argument",
        "Provide exactly one target: userId, topic, or toAll=true."
      );
    }
    const message = {
      notification: { title, body },
      data: data.data ?? {},
    };
    if (userId) {
      const tokensSnap = await db
        .collection("users")
        .doc(userId)
        .collection("fcmTokens")
        .get();
      const tokens = tokensSnap.docs.map((d) => d.id);
      if (tokens.length === 0) {
        throw new functions.https.HttpsError(
          "not-found",
          "No FCM token registered for this user."
        );
      }
      const res = await messaging.sendEachForMulticast({
        ...message,
        tokens,
      });
      await db.collection("notifications").add({
        userId,
        title,
        body,
        data: data.data ?? {},
        read: false,
        sentAt: admin.firestore.FieldValue.serverTimestamp(),
        createdAt: admin.firestore.FieldValue.serverTimestamp(),
      });
      return { successCount: res.successCount, failureCount: res.failureCount };
    }
    const targetTopic = toAll ? "all" : (topic as string);
    const messageId = await messaging.send({ ...message, topic: targetTopic });
    return { messageId, topic: targetTopic };
  }
);

// ---------------------------------------------------------------------------
// 7. onUserCreate — Auth trigger
//    Creates the Firestore profile the first time a user signs up
//    (Google or Phone OTP). The Android app must NOT rely on the client
//    to create this document with privileged fields — this trigger owns it.
//    Phone users have no email/displayName yet; the app completes the
//    profile (name, email, mobile) afterwards via an owner-only update.
// ---------------------------------------------------------------------------
export const onUserCreate = functions.auth.user().onCreate(async (user) => {
  const profile = {
    uid: user.uid,
    name: user.displayName ?? "",
    email: user.email ?? "",
    phoneNumber: user.phoneNumber ?? "",
    photoUrl: user.photoURL ?? "",
    role: "student",
    createdAt: admin.firestore.FieldValue.serverTimestamp(),
    updatedAt: admin.firestore.FieldValue.serverTimestamp(),
    lastActiveAt: admin.firestore.FieldValue.serverTimestamp(),
    isActive: true,
  };
  await db.collection("users").doc(user.uid).set(profile, { merge: true });
  functions.logger.info("Created profile for new user", { uid: user.uid });
});

// ---------------------------------------------------------------------------
// 8. purgeExpiredEnrollments — scheduled, daily 02:00 UTC
//    Marks enrollments whose expiresAt has passed as status "expired".
//    This is what makes Storage/Firestore rules stop authorising paid
//    content after expiry. It does NOT delete files from a device — the
//    Android app must clear its own app-private protected-PDF cache on
//    logout / expiry (docs/SECURITY.md).
// ---------------------------------------------------------------------------
export const purgeExpiredEnrollments = functions.pubsub
  .schedule("0 2 * * *")
  .timeZone("UTC")
  .onRun(async () => {
    const now = admin.firestore.Timestamp.now();
    const snap = await db
      .collection("enrollments")
      .where("status", "==", "active")
      .where("expiresAt", "<=", now)
      .limit(500)
      .get();
    const batch = db.batch();
    snap.docs.forEach((d) => {
      batch.update(d.ref, {
        status: "expired",
        updatedAt: admin.firestore.FieldValue.serverTimestamp(),
      });
    });
    await batch.commit();
    functions.logger.info(`Expired ${snap.size} enrollment(s).`);
    return null;
  });

// ---------------------------------------------------------------------------
// 9. healthCheck — HTTPS, no auth, no secrets. Used by uptime checks.
// ---------------------------------------------------------------------------
export const healthCheck = functions.https.onRequest((req, res) => {
  corsHandler(req, res, () => {
    res.status(200).json({ ok: true, service: "mlt-pathshala-functions" });
  });
});
