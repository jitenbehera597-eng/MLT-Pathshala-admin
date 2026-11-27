"use client";
import { useEffect, useState } from "react";
import { addDoc, collection, doc, getDocs, orderBy, query, serverTimestamp, updateDoc } from "firebase/firestore";
import { db } from "@/lib/firebase";
import DataTable from "@/components/DataTable";
import Modal from "@/components/Modal";
import Toast from "@/components/Toast";
import { formatDate, inr, type Course, type Enrollment } from "@/lib/types";

const inputCls = "mt-1 w-full rounded-lg border px-3 py-2";

export default function CoursesPage() {
  const [courses, setCourses] = useState<Course[]>([]);
  const [enrollments, setEnrollments] = useState<Enrollment[]>([]);
  const [loading, setLoading] = useState(true); const [toast, setToast] = useState(""); const [error, setError] = useState("");
  const [modal, setModal] = useState(false); const [selected, setSelected] = useState<Course | null>(null);
  const [title, setTitle] = useState(""); const [desc, setDesc] = useState(""); const [category, setCategory] = useState("");
  const [priceRupees, setPriceRupees] = useState(0); const [duration, setDuration] = useState(180);
  const [syllabus, setSyllabus] = useState(""); const [published, setPublished] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const [c, e] = await Promise.all([getDocs(query(collection(db, "courses"), orderBy("createdAt", "desc"))), getDocs(collection(db, "enrollments"))]);
      setCourses(c.docs.map((d) => ({ id: d.id, ...d.data() } as Course)));
      setEnrollments(e.docs.map((d) => ({ id: d.id, ...d.data() } as Enrollment)));
    } catch (err) { setError((err as Error).message); } finally { setLoading(false); }
  };
  useEffect(() => { load(); }, []);
  const flash = (m: string) => { setToast(m); setTimeout(() => setToast(""), 3500); };
  const openNew = () => { setSelected(null); setTitle(""); setDesc(""); setCategory(""); setPriceRupees(0); setDuration(180); setSyllabus(""); setPublished(false); setModal(true); };
  const openEdit = (c: Course) => { setSelected(c); setTitle(c.title); setDesc(c.description || ""); setCategory(c.category || ""); setPriceRupees((c.pricePaise || 0) / 100); setDuration(c.durationDays || 180); setSyllabus((c.syllabus || []).join("\n")); setPublished(c.isPublished); setModal(true); };
  const save = async () => {
    if (!title.trim()) return;
    const data = { title: title.trim(), description: desc.trim(), category: category.trim(), pricePaise: Math.round(priceRupees * 100), durationDays: duration, syllabus: syllabus.split("\n").map((s) => s.trim()).filter(Boolean), isPublished: published };
    if (selected) await updateDoc(doc(db, "courses", selected.id), data);
    else await addDoc(collection(db, "courses"), { ...data, createdAt: serverTimestamp() });
    setModal(false); flash(selected ? "Course updated." : "Course created."); load();
  };
  const togglePublish = async (c: Course) => { await updateDoc(doc(db, "courses", c.id), { isPublished: !c.isPublished }); flash(c.isPublished ? "Course unpublished." : "Course published."); load(); };

  return (
    <div>
      <h1 className="text-2xl font-bold text-navy">Course Management</h1>
      <p className="mb-6 text-sm text-slate-500">Prices are stored in paise (₹1 = 100 paise). Only verified payments unlock a course — enrolments are created server-side after payment verification, never from a client flag.</p>
      {error && <p role="alert" className="mb-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
      <button onClick={openNew} className="mb-4 rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-white">+ Create course</button>
      {loading ? <p className="text-slate-500">Loading…</p> : (
        <DataTable headers={["Course", "Category", "Price", "Duration", "Enrolled", "Status", "Created", ""]} empty="No courses yet."
          rows={courses.map((c) => [c.title, c.category || "—", c.pricePaise === 0 ? "Free" : inr(c.pricePaise), `${c.durationDays} days`, String(enrollments.filter((e) => e.courseId === c.id && e.status === "active").length), c.isPublished ? "✅ Published" : "⏸ Unpublished", formatDate(c.createdAt),
            <span key="a" className="flex gap-3"><button onClick={() => openEdit(c)} className="text-brand hover:underline">Edit</button><button onClick={() => togglePublish(c)} className="text-navy hover:underline">{c.isPublished ? "Unpublish" : "Publish"}</button></span>])} />
      )}
      {selected && (
        <div className="mt-6 rounded-xl border bg-white p-5 shadow-sm">
          <h2 className="font-semibold text-navy">Enrolled students — {selected.title}</h2>
          <p className="mt-2 text-sm text-slate-600">{enrollments.filter((e) => e.courseId === selected.id).length === 0 ? "No enrolments yet." : enrollments.filter((e) => e.courseId === selected.id).map((e) => `${e.userId} (${e.status}, expires ${formatDate(e.expiresAt)})`).join(" · ")}</p>
        </div>
      )}
      {modal && <Modal title={selected ? "Edit course" : "Create course"} onClose={() => setModal(false)}>
        <div className="space-y-3">
          <input className={inputCls} placeholder="Course title" value={title} onChange={(e) => setTitle(e.target.value)} />
          <textarea className={inputCls} rows={3} placeholder="Description" value={desc} onChange={(e) => setDesc(e.target.value)} />
          <input className={inputCls} placeholder="Category, e.g. DMLT / BMLT" value={category} onChange={(e) => setCategory(e.target.value)} />
          <div className="grid grid-cols-2 gap-3"><label className="text-sm">Price (₹, 0 = free)<input type="number" min="0" className={inputCls} value={priceRupees} onChange={(e) => setPriceRupees(Number(e.target.value))} /></label><label className="text-sm">Access duration (days)<input type="number" min="1" className={inputCls} value={duration} onChange={(e) => setDuration(Number(e.target.value))} /></label></div>
          <textarea className={inputCls} rows={4} placeholder="Syllabus — one topic per line" value={syllabus} onChange={(e) => setSyllabus(e.target.value)} />
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={published} onChange={(e) => setPublished(e.target.checked)} /> Published (visible to students)</label>
          <button onClick={save} className="w-full rounded-lg bg-brand py-2.5 font-semibold text-white">Save course</button>
        </div>
      </Modal>}
      <Toast message={toast} kind="success" />
    </div>
  );
}
