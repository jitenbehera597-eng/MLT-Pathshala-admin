"use client";
import { useState, useEffect, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { signInWithEmailAndPassword, onAuthStateChanged, sendPasswordResetEmail } from "firebase/auth";
import { auth, isFirebaseConfigured } from "@/lib/firebase";
import { isAdminUser } from "@/lib/admin";

function LoginInner() {
  const router = useRouter(); const params = useSearchParams();
  const [email, setEmail] = useState(""); const [password, setPassword] = useState("");
  const [error, setError] = useState(params.get("error") === "not-admin" ? "This account does not have admin access. Contact the platform owner." : "");
  const [info, setInfo] = useState(""); const [loading, setLoading] = useState(false);
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (u) => {
      if (u && (await isAdminUser(u).catch(() => false))) router.replace("/dashboard");
    });
    return () => unsub();
  }, [router]);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setError(""); setInfo(""); setLoading(true);
    try {
      const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
      if (!(await isAdminUser(cred.user))) { await auth.signOut(); setError("This account does not have admin access."); return; }
      router.replace("/dashboard");
    } catch (err) {
      const code = (err as { code?: string }).code || "";
      setError(code === "auth/invalid-credential" ? "Incorrect email or password." : code === "auth/user-not-found" ? "No admin account with this email." : code === "auth/too-many-requests" ? "Too many attempts. Try again later." : "Sign-in failed. Check your connection and try again.");
    } finally { setLoading(false); }
  };
  const reset = async () => {
    if (!email.trim()) { setError("Enter your email first, then use Forgot password."); return; }
    try { await sendPasswordResetEmail(auth, email.trim()); setInfo("Password reset email sent. Check your inbox."); }
    catch { setError("Could not send a reset email for that address."); }
  };
  return (
    <main className="flex min-h-screen items-center justify-center bg-navy-50 px-4">
      <div className="w-full max-w-md rounded-2xl bg-white p-8 shadow-lg">
        <div className="mb-1 flex h-12 w-12 items-center justify-center rounded-xl bg-navy text-xl font-bold text-white">M</div>
        <h1 className="text-2xl font-bold text-navy">MLT Pathshala</h1>
        <p className="mb-6 text-sm text-slate-500">Admin Dashboard — sign in with your admin email and password.</p>
        {!isFirebaseConfigured && <p className="mb-4 rounded-lg bg-amber-50 p-3 text-sm text-amber-800">Firebase is not configured. Copy <code>.env.example</code> to <code>.env.local</code> and add the real Firebase web-app keys, then restart.</p>}
        {error && <p role="alert" className="mb-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
        {info && <p className="mb-4 rounded-lg bg-emerald-50 p-3 text-sm text-emerald-700">{info}</p>}
        <form onSubmit={submit} className="space-y-4">
          <div><label className="block text-sm font-medium">Email</label><input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} className="mt-1 w-full rounded-lg border px-3 py-2.5" placeholder="admin@mltpathshala.in" autoComplete="email" /></div>
          <div><label className="block text-sm font-medium">Password</label><input type="password" required value={password} onChange={(e) => setPassword(e.target.value)} className="mt-1 w-full rounded-lg border px-3 py-2.5" placeholder="••••••••" autoComplete="current-password" /></div>
          <button type="submit" disabled={loading} className="w-full rounded-lg bg-brand py-2.5 font-semibold text-white hover:bg-brand-600 disabled:opacity-50">{loading ? "Signing in…" : "Sign in"}</button>
        </form>
        <button onClick={reset} className="mt-4 w-full text-center text-sm text-brand hover:underline">Forgot password?</button>
        <p className="mt-6 text-center text-xs text-slate-400">Admin access requires the <code>admin: true</code> custom claim, set server-side. Student accounts cannot sign in here.</p>
      </div>
    </main>
  );
}
export default function LoginPage() { return <Suspense><LoginInner /></Suspense>; }
