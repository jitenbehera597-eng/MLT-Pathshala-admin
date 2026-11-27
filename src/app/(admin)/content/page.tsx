"use client";
import { useEffect, useState } from "react";
import { addDoc, collection, deleteDoc, doc, getDocs, orderBy, query, serverTimestamp, updateDoc } from "firebase/firestore";
import { db } from "@/lib/firebase";
import DataTable from "@/components/DataTable";
import Modal from "@/components/Modal";
import UploadField from "@/components/UploadField";
import Toast from "@/components/Toast";
import { formatDate, type NoteDoc, type Subject, type Chapter } from "@/lib/types";

type Tab = "subjects" | "chapters" | "files";
const inputCls = "mt-1 w-full rounded-lg border px-3 py-2";

export default function ContentPage() {
  const [tab, setTab] = useState<Tab>("subjects");
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [chapters, setChapters] = useState<Chapter[]>([]);
  const [files, setFiles] = useState<NoteDoc[]>([]);
  const [loading, setLoading] = useState(true); const [toast, setToast] = useState(""); const [error, setError] = useState("");
  const [modal, setModal] = useState<"subject" | "chapter" | "file" | null>(null);
  const [name, setName] = useState(""); const [code, setCode] = useState(""); const [desc, setDesc] = useState("");
  const [subjectId, setSubjectId] = useState(""); const [chapterId, setChapterId] = useState("");
  const [title, setTitle] = useState(""); const [kind, setKind] = useState<"note" | "book" | "paper">("note");
  const [isProtected, setIsProtected] = useState(true); const [uploaded, setUploaded] = useState<{ url: string; path: string; size: number } | null>(null);

  const load = async () => {
    setLoading(true);
    try {
      const [s, c, n, b] = await Promise.all([
        getDocs(query(collection(db, "subjects"), orderBy("order"))),
        getDocs(query(collection(db, "chapters"), orderBy("order"))),
        getDocs(collection(db, "notes")), getDocs(collection(db, "books")),
      ]);
      setSubjects(s.docs.map((d) => ({ id: d.id, ...d.data() } as Subject)));
      setChapters(c.docs.map((d) => ({ id: d.id, ...d.data() } as Chapter)));
      setFiles([...n.docs.map((d) => ({ id: d.id, ...d.data() } as NoteDoc)), ...b.docs.map((d) => ({ id: d.id, ...d.data() } as NoteDoc))]);
    } catch (e) { setError((e as Error).message); } finally { setLoading(false); }
  };
  useEffect(() => { load(); }, []);
  const flash = (m: string) => { setToast(m); setTimeout(() => setToast(""), 3500); };
  const resetForm = () => { setName(""); setCode(""); setDesc(""); setTitle(""); setUploaded(null); setSubjectId(subjects[0]?.id || ""); setChapterId(""); };

  const saveSubject = async () => {
    if (!name.trim()) return;
    await addDoc(collection(db, "subjects"), { name: name.trim(), code: code.trim(), description: desc.trim(), order: subjects.length + 1, createdAt: serverTimestamp() });
    setModal(null); resetForm(); flash("Subject added."); load();
  };
  const saveChapter = async () => {
    if (!name.trim() || !subjectId) return;
    await addDoc(collection(db, "chapters"), { name: name.trim(), subjectId, description: desc.trim(), order: chapters.filter((c) => c.subjectId === subjectId).length + 1, createdAt: serverTimestamp() });
    setModal(null); resetForm(); flash("Chapter added."); load();
  };
  const saveFile = async () => {
    if (!title.trim() || !subjectId || !uploaded) { setError("Title, subject and an uploaded PDF are required."); return; }
    // Protected notes go under protected/ (Storage rules deny public reads);
    // downloadable books/papers go under public/. The Android app enforces
    // FLAG_SECURE + app-private storage for isProtected=true.
    const coll = kind === "note" ? "notes" : "books";
    await addDoc(collection(db, coll), { title: title.trim(), subjectId, chapterId: chapterId || null, kind, isProtected: kind === "note" ? isProtected : false, storagePath: uploaded.path, fileUrl: kind === "note" && isProtected ? null : uploaded.url, fileSize: uploaded.size, createdAt: serverTimestamp() });
    setModal(null); resetForm(); flash("File uploaded and saved."); load();
  };
  const remove = async (coll: string, id: string, label: string) => {
    if (!confirm(`Delete ${label}? This cannot be undone.`)) return;
    await deleteDoc(doc(db, coll, id)); flash("Deleted."); load();
  };

  return (
    <div>
      <h1 className="text-2xl font-bold text-navy">Content Management</h1>
      <p className="mb-6 text-sm text-slate-500">Subjects, chapters and PDF study material. Choose per file whether it is a protected note (in-app only) or a downloadable book / exam paper.</p>
      {error && <p role="alert" className="mb-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
      <div className="mb-5 flex flex-wrap gap-2">
        {(["subjects", "chapters", "files"] as Tab[]).map((t) => (
          <button key={t} onClick={() => setTab(t)} className={`rounded-full px-4 py-2 text-sm font-medium capitalize ${tab === t ? "bg-navy text-white" : "bg-white text-navy border"}`}>{t}</button>
        ))}
      </div>
      {loading ? <p className="text-slate-500">Loading…</p> : tab === "subjects" ? (
        <>
          <button onClick={() => { resetForm(); setModal("subject"); }} className="mb-4 rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-white">+ Add subject</button>
          <DataTable headers={["Subject", "Code", "Chapters", "Created", ""]} rows={subjects.map((s) => [s.name, s.code || "—", String(chapters.filter((c) => c.subjectId === s.id).length), formatDate(s.createdAt), <button key="d" onClick={() => remove("subjects", s.id, s.name)} className="text-red-600 hover:underline">Delete</button>])} empty="No subjects yet. Add one to organise notes and questions." />
        </>
      ) : tab === "chapters" ? (
        <>
          <button onClick={() => { resetForm(); setSubjectId(subjects[0]?.id || ""); setModal("chapter"); }} className="mb-4 rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-white">+ Add chapter</button>
          <DataTable headers={["Chapter", "Subject", "Created", ""]} rows={chapters.map((c) => [c.name, subjects.find((s) => s.id === c.subjectId)?.name || c.subjectId, formatDate(c.createdAt), <button key="d" onClick={() => remove("chapters", c.id, c.name)} className="text-red-600 hover:underline">Delete</button>])} empty="No chapters yet." />
        </>
      ) : (
        <>
          <button onClick={() => { resetForm(); setModal("file"); }} className="mb-4 rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-white">+ Upload PDF</button>
          <DataTable headers={["Title", "Type", "Access", "Subject", "Size", "Created", ""]} rows={files.map((f) => [f.title, f.kind, f.isProtected ? "🔒 Protected (in-app only)" : "⬇ Downloadable", subjects.find((s) => s.id === f.subjectId)?.name || f.subjectId, f.fileSize ? `${Math.round(f.fileSize / 1024)} KB` : "—", formatDate(f.createdAt), <button key="d" onClick={() => remove(f.kind === "note" ? "notes" : "books", f.id, f.title)} className="text-red-600 hover:underline">Delete</button>])} empty="No PDFs uploaded yet." />
        </>
      )}

      {modal === "subject" && <Modal title="Add subject" onClose={() => setModal(null)}>
        <div className="space-y-3"><input className={inputCls} placeholder="Subject name, e.g. Haematology" value={name} onChange={(e) => setName(e.target.value)} /><input className={inputCls} placeholder="Code (optional)" value={code} onChange={(e) => setCode(e.target.value)} /><textarea className={inputCls} placeholder="Description (optional)" value={desc} onChange={(e) => setDesc(e.target.value)} /><button onClick={saveSubject} className="w-full rounded-lg bg-brand py-2.5 font-semibold text-white">Save subject</button></div>
      </Modal>}
      {modal === "chapter" && <Modal title="Add chapter" onClose={() => setModal(null)}>
        <div className="space-y-3">
          <select className={inputCls} value={subjectId} onChange={(e) => setSubjectId(e.target.value)}>{subjects.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select>
          <input className={inputCls} placeholder="Chapter name" value={name} onChange={(e) => setName(e.target.value)} />
          <textarea className={inputCls} placeholder="Description (optional)" value={desc} onChange={(e) => setDesc(e.target.value)} />
          <button onClick={saveChapter} className="w-full rounded-lg bg-brand py-2.5 font-semibold text-white">Save chapter</button>
        </div>
      </Modal>}
      {modal === "file" && <Modal title="Upload PDF" onClose={() => setModal(null)}>
        <div className="space-y-3">
          <input className={inputCls} placeholder="Title, e.g. Haematology Notes — Unit 1" value={title} onChange={(e) => setTitle(e.target.value)} />
          <select className={inputCls} value={kind} onChange={(e) => setKind(e.target.value as "note" | "book" | "paper")}>
            <option value="note">Protected note (in-app only)</option><option value="book">Downloadable book</option><option value="paper">Downloadable exam paper</option>
          </select>
          <select className={inputCls} value={subjectId} onChange={(e) => setSubjectId(e.target.value)}><option value="">Select subject…</option>{subjects.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select>
          <select className={inputCls} value={chapterId} onChange={(e) => setChapterId(e.target.value)}><option value="">No chapter (optional)</option>{chapters.filter((c) => c.subjectId === subjectId).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
          {kind === "note" && <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={isProtected} onChange={(e) => setIsProtected(e.target.checked)} /> Protected — no download, in-app viewer only (FLAG_SECURE)</label>}
          <UploadField path={kind === "note" && isProtected ? "protected/notes" : "public/files"} accept="application/pdf" label="PDF file" onUploaded={(url, path, size) => setUploaded({ url, path, size })} />
          {uploaded && <p className="text-sm text-emerald-700">✓ Uploaded ({Math.round(uploaded.size / 1024)} KB). Save to publish it to students.</p>}
          <button onClick={saveFile} disabled={!uploaded} className="w-full rounded-lg bg-brand py-2.5 font-semibold text-white disabled:opacity-50">Save file</button>
        </div>
      </Modal>}
      <Toast message={toast} kind="success" />
    </div>
  );
}
