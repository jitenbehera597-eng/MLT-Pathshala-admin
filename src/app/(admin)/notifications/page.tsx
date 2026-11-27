"use client";
import { useEffect, useState } from "react";
import { addDoc, collection, deleteDoc, doc, getDocs, orderBy, query, serverTimestamp } from "firebase/firestore";
import { httpsCallable } from "firebase/functions";
import { db, functions } from "@/lib/firebase";
import DataTable from "@/components/DataTable";
import Modal from "@/components/Modal";
import Toast from "@/components/Toast";
import { formatDate, type Announcement } from "@/lib/types";

const inputCls = "mt-1 w-full rounded-lg border px-3 py-2";

export default function NotificationsPage() {
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [loading, setLoading] = useState(true); const [toast, setToast] = useState(""); const [error, setError] = useState("");
  const [modal, setModal] = useState(false);
  const [title, setTitle] = useState(""); const [body, setBody] = useState(""); const [sendPush, setSendPush] = useState(true);

  const load = async () => {
    setLoading(true);
    try {
      const snap = await getDocs(query(collection(db, "announcements"), orderBy("createdAt", "desc")));
      setAnnouncements(snap.docs.map((d) => ({ id: d.id, ...d.data() } as Announcement)));
    } catch (e) { setError((e as Error).message); } finally { setLoading(false); }
  };
  useEffect(() => { load(); }, []);
  const flash = (m: string) => { setToast(m); setTimeout(() => setToast(""), 4000); };

  const save = async () => {
    if (!title.trim() || !body.trim()) return;
    setError("");
    try {
      await addDoc(collection(db, "announcements"), { title: title.trim(), body: body.trim(), audience: "all", createdAt: serverTimestamp() });
      if (sendPush) {
        // Server-side FCM send — the callable Cloud Function `sendNotification`
        // (see firebase/functions/) verifies the admin claim before sending.
        try { await httpsCallable(functions, "sendNotification")({ title: title.trim(), body: body.trim(), topic: "all-students" }); }
        catch (e) { setError(`Announcement saved, but push failed: ${(e as Error).message}. Deploy firebase/functions with sendNotification to enable FCM.`); }
      }
      setModal(false); setTitle(""); setBody(""); flash("Announcement published."); load();
    } catch (e) { setError((e as Error).message); }
  };

  return (
    <div>
      <h1 className="text-2xl font-bold text-navy">Notifications &amp; Announcements</h1>
      <p className="mb-6 text-sm text-slate-500">Announcements appear on the student Home screen. With push enabled, the same message is sent via FCM to all students through the server-side <code>sendNotification</code> Cloud Function.</p>
      {error && <p role="alert" className="mb-4 rounded-lg bg-amber-50 p-3 text-sm text-amber-800">{error}</p>}
      <button onClick={() => setModal(true)} className="mb-4 rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-white">+ New announcement</button>
      {loading ? <p className="text-slate-500">Loading…</p> : (
        <DataTable headers={["Title", "Message", "Audience", "Created", ""]} empty="No announcements yet."
          rows={announcements.map((a) => [a.title, a.body, a.audience || "all", formatDate(a.createdAt), <button key="d" onClick={async () => { if (confirm("Delete this announcement?")) { await deleteDoc(doc(db, "announcements", a.id)); flash("Deleted."); load(); } }} className="text-red-600 hover:underline">Delete</button>])} />
      )}
      {modal && <Modal title="New announcement" onClose={() => setModal(false)}>
        <div className="space-y-3">
          <input className={inputCls} placeholder="Title" value={title} onChange={(e) => setTitle(e.target.value)} />
          <textarea className={inputCls} rows={4} placeholder="Message for students…" value={body} onChange={(e) => setBody(e.target.value)} />
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={sendPush} onChange={(e) => setSendPush(e.target.checked)} /> Also send as push notification (FCM, via Cloud Function)</label>
          <button onClick={save} className="w-full rounded-lg bg-brand py-2.5 font-semibold text-white">Publish</button>
        </div>
      </Modal>}
      <Toast message={toast} kind="success" />
    </div>
  );
}
