"use client";
export default function Toast({ message, kind }: { message: string; kind?: "success" | "error" | "info" }) {
  if (!message) return null;
  const color = kind === "error" ? "bg-red-600" : kind === "success" ? "bg-emerald-600" : "bg-navy";
  return <div className={`fixed bottom-4 left-1/2 z-[60] -translate-x-1/2 rounded-lg px-4 py-2.5 text-sm font-medium text-white shadow-lg ${color}`}>{message}</div>;
}
