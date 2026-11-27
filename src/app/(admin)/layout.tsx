"use client";
import Sidebar from "@/components/Sidebar";
import { useRequireAdmin } from "@/lib/admin";

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const { checking, isAdmin } = useRequireAdmin();
  if (checking) return <main className="flex min-h-screen items-center justify-center text-slate-500">Checking admin access…</main>;
  if (!isAdmin) return <main className="flex min-h-screen items-center justify-center text-slate-500">Redirecting to sign-in…</main>;
  return (
    <div className="min-h-screen bg-slate-50">
      <Sidebar />
      <div className="pt-14 lg:pl-60 lg:pt-0"><main className="mx-auto max-w-7xl p-4 sm:p-6">{children}</main></div>
    </div>
  );
}
