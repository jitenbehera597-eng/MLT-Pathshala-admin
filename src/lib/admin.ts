"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { onAuthStateChanged, type User } from "firebase/auth";
import { auth, isFirebaseConfigured } from "./firebase";

/**
 * Admin gate — defence in depth, NOT the only protection.
 * Every admin page calls useRequireAdmin(). It checks the Firebase Auth
 * custom claim `admin: true` on the ID token (set server-side by a
 * Firebase Function / Admin SDK — never in this frontend).
 * Firestore Security Rules in firebase/firestore.rules independently
 * enforce the same claim, so hiding UI buttons alone is never trusted.
 */
export function useRequireAdmin() {
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  const [checking, setChecking] = useState(true);
  const [isAdmin, setIsAdmin] = useState(false);
  useEffect(() => {
    if (!isFirebaseConfigured) { setChecking(false); return; }
    const unsub = onAuthStateChanged(auth, async (u) => {
      if (!u) { router.replace("/login"); return; }
      try {
        const token = await u.getIdTokenResult(true);
        if (token.claims.admin === true) { setUser(u); setIsAdmin(true); }
        else router.replace("/login?error=not-admin");
      } catch { router.replace("/login?error=auth"); }
      finally { setChecking(false); }
    });
    return () => unsub();
  }, [router]);
  return { user, isAdmin, checking };
}
export async function isAdminUser(user: User): Promise<boolean> {
  const token = await user.getIdTokenResult(true);
  return token.claims.admin === true;
}
