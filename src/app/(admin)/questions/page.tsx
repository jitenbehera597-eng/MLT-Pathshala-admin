"use client";
import { useEffect, useState } from "react";
import { addDoc, collection, deleteDoc, doc, getDocs, orderBy, query, serverTimestamp, writeBatch } from "firebase/firestore";
import { db } from "@/lib/firebase";
import DataTable from "@/components/DataTable";
import Modal from "@/components/Modal";
import UploadField from "@/components/UploadField";
import Toast from "@/components/Toast";
import { downloadText, parseQuestionCsv, QUESTION_CSV_SAMPLE } from "@/lib/csv";
import { formatDate, type Chapter, type Question, type Subject } from "@/lib/types";

const inputCls = "mt-1 w-full rounded-lg border px-3 py-2";
const OPTS = ["A", "B", "C", "D"] as const;

export default function QuestionsPage() {
  const [questions, setQuestions] = useState<Question[]>([]);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [chapters, setChapters] = useState<Chapter[]>([]);
  const [filterSubject, setFilterSubject] = useState("");
  const [loading, setLoading] = useState(true); const [toast, setToast] = useState(""); const [error, setError] = useState("");
  const [modal, setModal] = useState<"add" | "csv" | null>(null);
  const [q, setQ] = useState(""); const [opts, setOpts] = useState(["", "", "", ""]); const [correct, setCorrect] = useState<"A" | "B" | "C" | "D">("A");
  const [explanation, setExplanation] = useState(""); const [subjectId, setSubjectId] = useState(""); const [chapterId, setChapterId] = useState("");
  const [imageUrl, setImageUrl] = useState(""); const [marks, setMarks] = useState(1); const [neg, setNeg] = useState(0.25);
  const [csvText, setCsvText] = useState(""); const [csvReport, setCsvReport] = useState("");

  const load = async () => {
    setLoading(true);
    try {
      const [qs, s, c] = await Promise.all([getDocs(query(collection(db, "questions"), orderBy("createdAt", "desc"))), getDocs(collection(db, "subjects")), getDocs(collection(db, "chapters"))]);
      setQuestions(qs.docs.map((d) => ({ id: d.id, ...d.data() } as Question)));
      setSubjects(s.docs.map((d) => ({ id: d.id, ...d.data() } as Subject)));
      setChapters(c.docs.map((d) => ({ id: d.id, ...d.data() } as Chapter)));
    } catch (e) { setError((e as Error).message); } finally { setLoading(false); }
  };
  useEffect(() => { load(); }, []);
  const flash = (m: string) => { setToast(m); setTimeout(() => setToast(""), 4000); };

  const saveQuestion = async () => {
    if (!q.trim() || opts.some((o) => !o.trim()) || !subjectId) { setError("Question, all four options and a subject are required."); return; }
    await addDoc(collection(db, "questions"), { question: q.trim(), optionA: opts[0], optionB: opts[1], optionC: opts[2], optionD: opts[3], correctOption: correct, explanation: explanation.trim(), subjectId, chapterId: chapterId || null, imageUrl: imageUrl || null, marks, negativeMarks: neg, createdAt: serverTimestamp() });
    setModal(null); flash("Question added."); load();
  };
  const importCsv = async () => {
    const { valid, errors } = parseQuestionCsv(csvText);
    if (!valid.length) { setCsvReport(errors.join("\n") || "No valid rows found."); return; }
    const batch = writeBatch(db);
    valid.forEach(({ row }) => batch.set(doc(collection(db, "questions")), { ...row, createdAt: serverTimestamp() }));
    await batch.commit();
    setCsvReport(`Imported ${valid.length} question(s).${errors.length ? `\nSkipped ${errors.length} row(s):\n${errors.join("\n")}` : ""}`);
    flash(`Imported ${valid.length} question(s).`); load();
  };
  const filtered = filterSubject ? questions.filter((x) => x.subjectId === filterSubject) : questions;

  return (
    <div>
      <h1 className="text-2xl font-bold text-navy">MCQ Management</h1>
      <p className="mb-6 text-sm text-slate-500">Create questions one by one or bulk-upload with CSV. Image-based questions: upload an image and attach its URL.</p>
      {error && <p role="alert" className="mb-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <button onClick={() => { setSubjectId(subjects[0]?.id || ""); setModal("add"); }} className="rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-white">+ Add question</button>
        <button onClick={() => setModal("csv")} className="rounded-lg border bg-white px-4 py-2 text-sm font-semibold text-navy">CSV bulk upload</button>
        <button onClick={() => downloadText("mlt-questions-sample.csv", QUESTION_CSV_SAMPLE)} className="rounded-lg border bg-white px-4 py-2 text-sm text-navy">Download sample CSV</button>
        <select className="rounded-lg border px-3 py-2 text-sm" value={filterSubject} onChange={(e) => setFilterSubject(e.target.value)}>
          <option value="">All subjects</option>{subjects.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
        </select>
      </div>
      {loading ? <p className="text-slate-500">Loading…</p> : (
        <DataTable headers={["Question", "Subject", "Correct", "Marks / Neg.", "Created", ""]} empty="No questions yet."
          rows={filtered.map((x) => [x.imageUrl ? `🖼 ${x.question}` : x.question, subjects.find((s) => s.id === x.subjectId)?.name || x.subjectId, x.correctOption, `${x.marks ?? 1} / ${x.negativeMarks ?? 0}`, formatDate(x.createdAt), <button key="d" onClick={async () => { if (confirm("Delete this question?")) { await deleteDoc(doc(db, "questions", x.id)); flash("Deleted."); load(); } }} className="text-red-600 hover:underline">Delete</button>])} />
      )}
      {modal === "add" && <Modal title="Add question" onClose={() => setModal(null)}>
        <div className="space-y-3">
          <textarea className={inputCls} rows={3} placeholder="Question text" value={q} onChange={(e) => setQ(e.target.value)} />
          {OPTS.map((o, i) => (
            <div key={o} className="flex items-center gap-2"><input type="radio" name="correct" checked={correct === o} onChange={() => setCorrect(o)} aria-label={`Mark ${o} correct`} /><span className="w-5 font-semibold">{o}.</span><input className="w-full rounded-lg border px-3 py-2" placeholder={`Option ${o}`} value={opts[i]} onChange={(e) => setOpts(opts.map((v, j) => (j === i ? e.target.value : v)))} /></div>
          ))}
          <p className="text-xs text-slate-500">Select the radio next to the correct option.</p>
          <textarea className={inputCls} rows={2} placeholder="Explanation (shown after the test)" value={explanation} onChange={(e) => setExplanation(e.target.value)} />
          <select className={inputCls} value={subjectId} onChange={(e) => setSubjectId(e.target.value)}><option value="">Select subject…</option>{subjects.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select>
          <select className={inputCls} value={chapterId} onChange={(e) => setChapterId(e.target.value)}><option value="">No chapter</option>{chapters.filter((c) => c.subjectId === subjectId).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
          <div className="grid grid-cols-2 gap-3"><label className="text-sm">Marks<input type="number" step="0.25" min="0" className={inputCls} value={marks} onChange={(e) => setMarks(Number(e.target.value))} /></label><label className="text-sm">Negative marks<input type="number" step="0.05" min="0" className={inputCls} value={neg} onChange={(e) => setNeg(Number(e.target.value))} /></label></div>
          <UploadField path="questions/images" accept="image/*" label="Question image (optional)" onUploaded={(url) => setImageUrl(url)} />
          {imageUrl && <p className="break-all text-xs text-emerald-700">✓ Image attached: {imageUrl}</p>}
          <button onClick={saveQuestion} className="w-full rounded-lg bg-brand py-2.5 font-semibold text-white">Save question</button>
        </div>
      </Modal>}
      {modal === "csv" && <Modal title="CSV bulk upload" onClose={() => setModal(null)}>
        <div className="space-y-3">
          <p className="text-sm text-slate-600">Header row (exact): <code className="break-all text-xs">question,optionA,optionB,optionC,optionD,correctOption,explanation,subjectId,chapterId,imageUrl,marks,negativeMarks</code><br />correctOption is A–D. subjectId must match a subject document ID (see Content). explanation, chapterId, imageUrl, marks, negativeMarks are optional.</p>
          <textarea className={inputCls} rows={8} placeholder="Paste CSV here…" value={csvText} onChange={(e) => setCsvText(e.target.value)} />
          <button onClick={() => downloadText("mlt-questions-sample.csv", QUESTION_CSV_SAMPLE)} className="text-sm text-brand hover:underline">Download sample CSV</button>
          <button onClick={importCsv} className="w-full rounded-lg bg-brand py-2.5 font-semibold text-white">Validate &amp; import</button>
          {csvReport && <pre className="whitespace-pre-wrap rounded-lg bg-slate-100 p-3 text-xs">{csvReport}</pre>}
        </div>
      </Modal>}
      <Toast message={toast} kind="success" />
    </div>
  );
}
