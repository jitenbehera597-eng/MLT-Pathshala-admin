import type { ReactNode } from "react";
export default function DataTable({ headers, rows, empty }: { headers: string[]; rows: ReactNode[][]; empty?: string }) {
  return (
    <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-sm">
      <table className="w-full min-w-[640px] text-left text-sm">
        <thead><tr className="border-b bg-slate-50 text-slate-500">{headers.map((h) => <th key={h} className="px-4 py-3 font-medium">{h}</th>)}</tr></thead>
        <tbody>
          {rows.length === 0 && <tr><td colSpan={headers.length} className="px-4 py-8 text-center text-slate-400">{empty || "No records yet."}</td></tr>}
          {rows.map((r, i) => <tr key={i} className="border-b last:border-0 hover:bg-slate-50">{r.map((c, j) => <td key={j} className="px-4 py-3 align-top">{c}</td>)}</tr>)}
        </tbody>
      </table>
    </div>
  );
}
