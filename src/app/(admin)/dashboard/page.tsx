"use client";
import { useEffect, useState } from "react";
import { collection, getDocs, limit, orderBy, query } from "firebase/firestore";
import { db, isFirebaseConfigured } from "@/lib/firebase";
import StatCard from "@/components/StatCard";
import DataTable from "@/components/DataTable";
import { formatDate, inr, type Payment } from "@/lib/types";

interface Activity { id: string; label: string; when: unknown; kind: string; }

export default function DashboardPage() {
  const [stats, setStats] = useState({ students: 0, active: 0, courses: 0, purchases: 0, revenuePaise: 0 });
  const [activity, setActivity] = useState<Activity[]>([]);
  const [monthly, setMonthly] = useState<{ label: string; value: number }[]>([]);
  const [loading, setLoading] = useState(true); const [error, setError] = useState("");
  useEffect(() => {
    (async () => {
      if (!isFirebaseConfigured) { setError("Firebase is not configured — add .env.local keys."); setLoading(false); return; }
      try {
        const [usersSnap, coursesSnap, paymentsSnap] = await Promise.all([
          getDocs(collection(db, "users")), getDocs(collection(db, "courses")), getDocs(collection(db, "payments")),
        ]);
        const users = usersSnap.docs.map((d) => d.data());
        const payments = paymentsSnap.docs.map((d) => ({ id: d.id, ...d.data() } as Payment));
        const verified = payments.filter((p) => p.status === "verified");
        const now = Date.now();
        const active = users.filter((u) => { const t = (u.lastActiveAt as { toMillis?: () => number })?.toMillis?.(); return t && now - t < 30 * 24 * 3600 * 1000; }).length;
        setStats({ students: usersSnap.size, active, courses: coursesSnap.size, purchases: verified.length, revenuePaise: verified.reduce((s, p) => s + (p.amountPaise || 0), 0) });
        // Revenue by month (last 6 months) — simple SVG bar chart, no extra dependency.
        const buckets = new Map<string, number>();
        for (let i = 5; i >= 0; i--) { const d = new Date(); d.setMonth(d.getMonth() - i); buckets.set(d.toLocaleDateString("en-IN", { month: "short" }), 0); }
        verified.forEach((p) => { const d = (p.createdAt as { toDate?: () => Date })?.toDate?.(); if (!d) return; const k = d.toLocaleDateString("en-IN", { month: "short" }); if (buckets.has(k)) buckets.set(k, (buckets.get(k) || 0) + p.amountPaise); });
        setMonthly([...buckets.entries()].map(([label, value]) => ({ label, value: Math.round(value / 100) })));
        const recentPayments = await getDocs(query(collection(db, "payments"), orderBy("createdAt", "desc"), limit(8)));
        const recentUsers = await getDocs(query(collection(db, "users"), orderBy("createdAt", "desc"), limit(5)));
        const acts: Activity[] = [
          ...recentPayments.docs.map((d) => { const p = d.data() as Payment; return { id: `p-${d.id}`, label: `Payment ${p.status}: ${p.courseTitle || p.courseId} — ${inr(p.amountPaise || 0)} (${p.userName || p.userId})`, when: p.createdAt, kind: "Payment" }; }),
          ...recentUsers.docs.map((d) => { const u = d.data(); return { id: `u-${d.id}`, label: `New student: ${u.name || u.email}`, when: u.createdAt, kind: "Student" }; }),
        ];
        acts.sort((a, b) => { const ta = (a.when as { toMillis?: () => number })?.toMillis?.() || 0; const tb = (b.when as { toMillis?: () => number })?.toMillis?.() || 0; return tb - ta; });
        setActivity(acts.slice(0, 10));
      } catch (e) { setError((e as Error).message); } finally { setLoading(false); }
    })();
  }, []);
  const max = Math.max(1, ...monthly.map((m) => m.value));
  return (
    <div>
      <h1 className="text-2xl font-bold text-navy">Dashboard</h1>
      <p className="mb-6 text-sm text-slate-500">Overview of MLT Pathshala students, courses and revenue.</p>
      {error && <p role="alert" className="mb-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
      {loading ? <p className="text-slate-500">Loading…</p> : (
        <>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-5">
            <StatCard label="Total students" value={String(stats.students)} icon="👥" />
            <StatCard label="Active students (30d)" value={String(stats.active)} icon="🟢" />
            <StatCard label="Total courses" value={String(stats.courses)} icon="🎓" />
            <StatCard label="Total purchases" value={String(stats.purchases)} icon="🛒" />
            <StatCard label="Revenue (verified)" value={inr(stats.revenuePaise)} icon="💰" />
          </div>
          <div className="mt-6 rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="mb-4 font-semibold text-navy">Revenue — last 6 months (₹)</h2>
            {monthly.every((m) => m.value === 0) ? <p className="text-sm text-slate-400">No verified payments in the last 6 months yet.</p> : (
              <div className="flex items-end gap-3" style={{ height: 160 }}>
                {monthly.map((m) => (
                  <div key={m.label} className="flex flex-1 flex-col items-center gap-1">
                    <span className="text-xs font-medium text-navy">₹{m.value.toLocaleString("en-IN")}</span>
                    <div className="w-full max-w-12 rounded-t bg-brand" style={{ height: `${Math.max(4, (m.value / max) * 110)}px` }} />
                    <span className="text-xs text-slate-500">{m.label}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
          <h2 className="mb-3 mt-8 font-semibold text-navy">Recent activity</h2>
          <DataTable headers={["Activity", "Type", "Date"]} empty="No recent activity yet."
            rows={activity.map((a) => [a.label, a.kind, formatDate(a.when)])} />
        </>
      )}
    </div>
  );
}
