"use client";
import { useEffect, useState } from "react";
import { collection, doc, getDocs, orderBy, query, updateDoc } from "firebase/firestore";
import { db } from "@/lib/firebase";
import DataTable from "@/components/DataTable";
import Modal from "@/components/Modal";
import Toast from "@/components/Toast";
import { formatDate, type Course, type Enrollment, type Payment, type UserDoc } from "@/lib/types";

export default function StudentsPage() {
  const [students, setStudents] = useState<UserDoc[]>([]);
  const [courses, setCourses] = useState<Course[]>([]);
  const [enrollments, setEnrollments] = useState<Enrollment[]>([]);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<UserDoc | null>(null);
  const [loading, setLoading] = useState(true); const [toast, setToast] = useState(""); const [error, setError] = useState("");
  useEffect(() => {
    (async () => {
      try {
        const [u, c, e, p] = await Promise.all([getDocs(query(collection(db, "users"), orderBy("createdAt", "desc"))), getDocs(collection(db, "courses")), getDocs(collection(db, "enrollments")), getDocs(collection(db, "payments"))]);
        setStudents(u.docs.map((d) => ({ id: d.id, ...d.data() } as UserDoc)));
        setCourses(c.docs.map((d) => ({ id: d.id, ...d.data() } as Course)));
        setEnrollments(e.docs.map((d) => ({ id: d.id, ...d.data() } as Enrollment)));
        setPayments(p.docs.map((d) => ({ id: d.id, ...d.data() } as Payment)));
      } catch (err) { setError((err as Error).message); } finally { setLoading(false); }
    })();
  }, []);
  const flash = (m: string) => { setToast(m); setTimeout(() => setToast(""), 3500); };
  const toggleBlock = async (u: UserDoc) => {
    await updateDoc(doc(db, "users", u.id), { isBlocked: !u.isBlocked });
    setStudents((s) => s.map((x) => (x.id === u.id ? { ...x, isBlocked: !x.isBlocked } : x)));
    flash(u.isBlocked ? "Student unblocked." : "Student blocked.");
  };
  const filtered = students.filter((u) => [u.name, u.email, u.mobile].join(" ").toLowerCase().includes(search.toLowerCase()));
  const courseName = (id: string) => courses.find((c) => c.id === id)?.title || id;

  return (
    <div>
      <h1 className="text-2xl font-bold text-navy">Student Management</h1>
      <p className="mb-6 text-sm text-slate-500">View profiles, purchased courses and test performance. Blocking a student revokes app access (enforced by Firestore rules and the app).</p>
      {error && <p role="alert" className="mb-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
      <input className="mb-4 w-full max-w-md rounded-lg border px-3 py-2" placeholder="Search by name, email or mobile…" value={search} onChange={(e) => setSearch(e.target.value)} />
      {loading ? <p className="text-slate-500">Loading…</p> : (
        <DataTable headers={["Student", "Email", "Mobile", "Courses", "Joined", "Status", ""]} empty="No students registered yet."
          rows={filtered.map((u) => [u.name || "—", u.email, u.mobile || "—", String(enrollments.filter((e) => e.userId === u.id && e.status === "active").length), formatDate(u.createdAt), u.isBlocked ? "⛔ Blocked" : "✅ Active",
            <span key="a" className="flex gap-3"><button onClick={() => setSelected(u)} className="text-brand hover:underline">View</button><button onClick={() => toggleBlock(u)} className="text-red-600 hover:underline">{u.isBlocked ? "Unblock" : "Block"}</button></span>])} />
      )}
      {selected && <Modal title={selected.name || selected.email} onClose={() => setSelected(null)}>
        <div className="space-y-3 text-sm">
          <p><strong>Email:</strong> {selected.email}</p>
          <p><strong>Mobile:</strong> {selected.mobile || "—"}</p>
          <p><strong>Role:</strong> {selected.role || "student"}</p>
          <p><strong>Joined:</strong> {formatDate(selected.createdAt)}</p>
          <p><strong>Last active:</strong> {formatDate(selected.lastActiveAt)}</p>
          <div><strong>Purchased / enrolled courses:</strong><ul className="mt-1 list-disc pl-5">{enrollments.filter((e) => e.userId === selected.id).length ? enrollments.filter((e) => e.userId === selected.id).map((e) => <li key={e.id}>{courseName(e.courseId)} — {e.status}, expires {formatDate(e.expiresAt)}</li>) : <li>None yet.</li>}</ul></div>
          <div><strong>Payments:</strong><ul className="mt-1 list-disc pl-5">{payments.filter((p) => p.userId === selected.id).length ? payments.filter((p) => p.userId === selected.id).map((p) => <li key={p.id}>{p.courseTitle || p.courseId} — {p.status} — ₹{(p.amountPaise / 100).toLocaleString("en-IN")}</li>) : <li>None yet.</li>}</ul></div>
          <p className="text-slate-500">Test performance: score history lives in the student&apos;s <code>testResults</code> subcollection in Firestore (read it in the Firebase console or via the analytics export).</p>
        </div>
      </Modal>}
      <Toast message={toast} kind="success" />
    </div>
  );
}
