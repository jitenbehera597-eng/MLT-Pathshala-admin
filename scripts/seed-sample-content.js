#!/usr/bin/env node
/**
 * MLT Pathshala — OPTIONAL sample-content seeder.
 * ============================================================
 * Seeds a small amount of SAMPLE catalogue content (one subject,
 * one chapter, one topic, one free note entry, one sample question,
 * one free course) so the Android app / admin dashboard can be
 * smoke-tested against a real Firestore project.
 *
 * *** REQUIRES REAL CREDENTIALS — NOTHING IS EMBEDDED HERE. ***
 * It reads a service-account JSON from the path in the
 * GOOGLE_APPLICATION_CREDENTIALS environment variable (or
 * --service-account <path>), and the project id from
 * FIREBASE_PROJECT_ID. It will NOT run without them, and it will
 * never write a real key into this repository.
 *
 * Usage:
 *   export GOOGLE_APPLICATION_CREDENTIALS=/path/to/serviceAccountKey.json
 *   export FIREBASE_PROJECT_ID=your-real-project-id
 *   node scripts/seed-sample-content.js [--dry-run]
 *
 * Run it ONCE against a dev project. Re-running is idempotent for the
 * fixed document ids used here (set with merge:true). Delete the
 * sample documents from the Firebase Console when real content exists.
 * This script does NOT create users, enrollments, or payments, and it
 * does NOT touch security rules.
 */
"use strict";

const fs = require("fs");
const path = require("path");

const args = process.argv.slice(2);
const dryRun = args.includes("--dry-run");
const saFlag = args.indexOf("--service-account");
const serviceAccountPath =
  (saFlag !== -1 && args[saFlag + 1]) || process.env.GOOGLE_APPLICATION_CREDENTIALS;
const projectId = process.env.FIREBASE_PROJECT_ID;

if (!serviceAccountPath || !fs.existsSync(serviceAccountPath)) {
  console.error(
    "ERROR: set GOOGLE_APPLICATION_CREDENTIALS to the path of a real " +
      "service-account JSON downloaded from the Firebase Console " +
      "(Project settings > Service accounts), or pass --service-account <path>."
  );
  process.exit(1);
}
if (!projectId) {
  console.error("ERROR: set FIREBASE_PROJECT_ID to your real Firebase project id.");
  process.exit(1);
}

const admin = require("firebase-admin");
admin.initializeApp({
  credential: admin.credential.cert(require(path.resolve(serviceAccountPath))),
  projectId,
});
const db = admin.firestore();
const now = admin.firestore.FieldValue.serverTimestamp();

// Sample content only — clearly labelled, safe to delete.
const docs = [
  {
    ref: "subjects/sample-haematology",
    data: {
      id: "sample-haematology",
      title: "Sample: Haematology",
      description: "SAMPLE CONTENT — delete after testing.",
      icon: "blood",
      order: 1,
      published: true,
      createdAt: now,
      updatedAt: now,
    },
  },
  {
    ref: "subjects/sample-haematology/chapters/sample-cbc",
    data: {
      id: "sample-cbc",
      subjectId: "sample-haematology",
      title: "Sample: Complete Blood Count",
      order: 1,
      published: true,
      createdAt: now,
      updatedAt: now,
    },
  },
  {
    ref: "subjects/sample-haematology/chapters/sample-cbc/topics/sample-rbc",
    data: {
      id: "sample-rbc",
      subjectId: "sample-haematology",
      chapterId: "sample-cbc",
      title: "Sample: Red Blood Cells",
      order: 1,
      published: true,
      createdAt: now,
      updatedAt: now,
    },
  },
  {
    ref: "notes/sample-note-rbc",
    data: {
      id: "sample-note-rbc",
      title: "Sample Note: Red Blood Cells (free, protected)",
      subjectId: "sample-haematology",
      chapterId: "sample-cbc",
      topicId: "sample-rbc",
      storagePath: "protected/sample-haematology/sample-note-rbc.pdf",
      isProtected: true,
      isFree: true,
      courseId: "",
      fileSizeBytes: 0,
      published: true,
      createdAt: now,
      updatedAt: now,
    },
  },
  {
    ref: "questions/sample-q1",
    data: {
      id: "sample-q1",
      questionText: "Sample: Which cell carries oxygen in blood?",
      options: ["Platelet", "Red blood cell", "White blood cell", "Plasma cell"],
      correctAnswerIndex: 1,
      explanation: "SAMPLE — red blood cells carry oxygen via haemoglobin.",
      subjectId: "sample-haematology",
      chapterId: "sample-cbc",
      topicId: "sample-rbc",
      marks: 1,
      negativeMarks: 0,
      published: true,
      createdAt: now,
      updatedAt: now,
    },
  },
  {
    ref: "courses/sample-free-course",
    data: {
      id: "sample-free-course",
      title: "Sample: Free Haematology Basics",
      description: "SAMPLE CONTENT — delete after testing.",
      category: "Haematology",
      pricePaise: 0,
      price: 0,
      currency: "INR",
      durationDays: 0,
      published: true,
      createdAt: now,
      updatedAt: now,
    },
  },
  {
    ref: "announcements/sample-welcome",
    data: {
      id: "sample-welcome",
      title: "Welcome to MLT Pathshala (sample)",
      body: "SAMPLE ANNOUNCEMENT — delete after testing.",
      published: true,
      createdAt: now,
      updatedAt: now,
    },
  },
];

async function main() {
  console.log(`Seeding sample content into project ${projectId} (dryRun=${dryRun})...`);
  for (const { ref, data } of docs) {
    console.log(`  ${dryRun ? "[dry-run] would write" : "writing"} ${ref}`);
    if (!dryRun) await db.doc(ref).set(data, { merge: true });
  }
  console.log(
    dryRun
      ? "Dry run complete — nothing was written."
      : "Done. Delete these sample documents from the Firebase Console when real content exists."
  );
  process.exit(0);
}

main().catch((e) => {
  console.error("Seed failed:", e);
  process.exit(1);
});
