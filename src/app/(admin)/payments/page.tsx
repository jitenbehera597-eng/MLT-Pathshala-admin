"use client";
import { useEffect, useState } from "react";
import { collection, getDocs, orderBy, query } from "firebase/firestore";
import { db } from "@/lib/firebase";
import DataTable from "@/components/DataTable";
import StatCard from "@/components/StatCard";
import { downloadText } from "@/lib/csv";
import { formatDate, inr, type Payment } from "@/lib/types";

export default function PaymentsPage() {
  const [payments, setPayments] = useState<Payment[]>([]);
  const [filter, setFilter] = useState("");
  const [loading, setLoading] = useState(true); const [error, setError] = useState("");
  useEffect(() => {
    (async () => {
      try {
        const snap = await getDocs(query(collection(db, "payments"), orderBy("createdAt", "desc")));
        setPayments(snap.docs.map((d) => ({ id: d.id, ...d.data() } as Payment)));
      } catch (e) { setError((e as Error).message); } finally { setLoading(false); }
    })();
  }, []);
  const verified = payments.filter((p) => p.status === "verified");
  const revenue = verified.reduce((s, p) => s + (p.amountPaise || 0), 0);
  const filtered = filter ? payments.filter((p) => p.status === filter) : payments;
  const exportCsv = () => {
    const rows = [["id", "userId", "userName", "courseId", "courseTitle", "amountPaise", "amountINR", "currency", "gateway", "gatewayOrderId", "gatewayPaymentId", "status", "createdAt"].join(",")];
    filtered.forEach((p) => rows.push([p.id, p.userId, `"${(p.userName || "").replace(/"/g, '""')}"`, p.courseId, `"${(p.courseTitle || "").replace(/"/g, '""')}"`, String(p.amountPaise || 0), String((p.amountPaise || 0) / 100), p.currency || "INR", p.gateway || "", p.gatewayOrderId || "", p.gatewayPaymentId || "", p.status, formatDate(p.createdAt)].join(",")));
    downloadText(`mlt-payments-${new Date().toISOString().slice(0, 10)}.csv`, rows.join("\n"));
  };
  const badge = (s: string) => s === "verified" ? "bg-emerald-100 text-emerald-800" : s === "failed" ? "bg-red-100 text-red-800" : s === "refunded" ? "bg-slate-200 text-slate-700" : "bg-amber-100 text-amber-800";
  return (
    <div>
      <h1 className="text-2xl font-bold text-navy">Payment Management</h1>
      <p className="mb-6 text-sm text-slate-500">Transactions are written only after server-side gateway verification (webhook / Cloud Function). A &ldquo;verified&rdquo; payment is the only status that creates an enrolment.</p>
      {error && <p role="alert" className="mb-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
      <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-3">
        <StatCard label="Revenue (verified)" value={inr(revenue)} icon="💰" />
        <StatCard label="Verified payments" value={String(verified.length)} icon="✅" />
        <StatCard label="Failed / refunded" value={String(payments.filter((p) => p.status === "failed" || p.status === "refunded").length)} icon="⚠️" />
      </div>
      <div className="mb-4 flex flex-wrap gap-2">
        <select className="rounded-lg border px-3 py-2 text-sm" value={filter} onChange={(e) => setFilter(e.target.value)}>
          <option value="">All statuses</option><option value="verified">Verified</option><option value="pending">Pending</option><option value="failed">Failed</option><option value="refunded">Refunded</option>
        </select>
        <button onClick={exportCsv} className="rounded-lg border bg-white px-4 py-2 text-sm font-semibold text-navy">Export CSV (revenue report)</button>
      </div>
      {loading ? <p className="text-slate-500">Loading…</p> : (
        <DataTable headers={["Date", "Student", "Course", "Amount", "Gateway", "Status"]} empty="No transactions yet."
          rows={filtered.map((p) => [formatDate(p.createdAt), p.userName || p.userId, p.courseTitle || p.courseId, inr(p.amountPaise || 0), `${p.gateway || "—"}${p.gatewayPaymentId ? ` · ${p.gatewayPaymentId}` : ""}`, <span key="s" className={`rounded-full px-2 py-0.5 text-xs font-medium ${badge(p.status)}`}>{p.status}</span>])} />
      )}
    </div>
  );
}
