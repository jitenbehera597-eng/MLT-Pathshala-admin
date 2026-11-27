"use client";
import { useState } from "react";
import { getAuth, signOut } from "firebase/auth";
import { useRouter } from "next/navigation";
import { isFirebaseConfigured } from "@/lib/firebase";

export default function SettingsPage() {
  const router = useRouter();
  const user = getAuth().currentUser;
  const [copied, setCopied] = useState("");
  const copy = (t: string) => { navigator.clipboard?.writeText(t); setCopied(t); setTimeout(() => setCopied(""), 2000); };
  return (
    <div>
      <h1 className="text-2xl font-bold text-navy">Settings</h1>
      <p className="mb-6 text-sm text-slate-500">Admin account and deployment notes.</p>
      <div className="max-w-2xl space-y-4">
        <div className="rounded-xl border bg-white p-5 shadow-sm">
          <h2 className="font-semibold text-navy">Signed in as</h2>
          <p className="mt-1 text-sm">{user?.email || "—"}</p>
          <p className="mt-1 text-xs text-slate-500">UID: {user?.uid || "—"}</p>
          <button onClick={async () => { await signOut(getAuth()); router.replace("/login"); }} className="mt-4 rounded-lg border px-4 py-2 text-sm font-semibold text-navy">Log out</button>
        </div>
        <div className="rounded-xl border bg-white p-5 shadow-sm">
          <h2 className="font-semibold text-navy">Firebase</h2>
          <p className="mt-1 text-sm">Project: <code>{process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || "(not configured)"}</code></p>
          <p className="mt-1 text-sm">Configured: {isFirebaseConfigured ? "Yes" : "No — add .env.local / Vercel env vars"}</p>
          <p className="mt-2 text-sm text-slate-600">Admin access is granted by the <code>admin: true</code> custom claim. Set it with the Firebase Admin SDK (see README) — never in this frontend. Firestore and Storage rules in <code>firebase/</code> enforce the same claim server-side.</p>
        </div>
        <div className="rounded-xl border bg-white p-5 shadow-sm">
          <h2 className="font-semibold text-navy">Granting admin access (run once, server-side)</h2>
          <pre className="mt-2 overflow-x-auto rounded-lg bg-slate-900 p-3 text-xs text-slate-100">{`// Node.js with a service-account key (keep the key private!)\nconst admin = require("firebase-admin");\nadmin.initializeApp();\nawait admin.auth().setCustomUserClaims("<USER_UID>", { admin: true });`}</pre>
          <button onClick={() => copy("admin.auth().setCustomUserClaims")} className="mt-2 text-sm text-brand hover:underline">{copied ? "Copied ✓" : "Copy snippet"}</button>
        </div>
      </div>
    </div>
  );
}
