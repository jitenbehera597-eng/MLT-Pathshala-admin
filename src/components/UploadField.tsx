"use client";
import { useState } from "react";
import { ref, uploadBytesResumable, getDownloadURL } from "firebase/storage";
import { storage } from "@/lib/firebase";

export default function UploadField({ path, accept, label, onUploaded }: { path: string; accept?: string; label?: string; onUploaded: (url: string, storagePath: string, size: number) => void }) {
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState("");
  const onChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]; if (!file) return;
    setError(""); setProgress(0);
    const storagePath = `${path}/${Date.now()}-${file.name.replace(/[^a-zA-Z0-9._-]/g, "_")}`;
    const task = uploadBytesResumable(ref(storage, storagePath), file);
    task.on("state_changed",
      (s) => setProgress(Math.round((s.bytesTransferred / s.totalBytes) * 100)),
      (err) => { setError(err.message); setProgress(null); },
      async () => { const url = await getDownloadURL(task.snapshot.ref); setProgress(null); onUploaded(url, storagePath, file.size); });
  };
  return (
    <div>
      <label className="block text-sm font-medium text-slate-700">{label || "Upload file"}</label>
      <input type="file" accept={accept} onChange={onChange} className="mt-1 block w-full text-sm file:mr-3 file:rounded-lg file:border-0 file:bg-brand file:px-3 file:py-2 file:text-white hover:file:bg-brand-600" />
      {progress !== null && <div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-200"><div className="h-full bg-brand transition-all" style={{ width: `${progress}%` }} /></div>}
      {progress !== null && <p className="mt-1 text-xs text-slate-500">Uploading… {progress}%</p>}
      {error && <p className="mt-1 text-xs text-red-600">{error}</p>}
    </div>
  );
}
