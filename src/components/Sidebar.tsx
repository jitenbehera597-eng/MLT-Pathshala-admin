"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import { signOut } from "firebase/auth";
import { auth } from "@/lib/firebase";

const NAV = [
  { href: "/dashboard", label: "Dashboard", icon: "▦" },
  { href: "/content", label: "Content", icon: "📚" },
  { href: "/questions", label: "Questions", icon: "❓" },
  { href: "/courses", label: "Courses", icon: "🎓" },
  { href: "/students", label: "Students", icon: "👥" },
  { href: "/payments", label: "Payments", icon: "💳" },
  { href: "/notifications", label: "Notifications", icon: "🔔" },
  { href: "/settings", label: "Settings", icon: "⚙️" },
];

export default function Sidebar() {
  const pathname = usePathname();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const logout = async () => { await signOut(auth); router.replace("/login"); };
  const links = (
    <nav className="flex flex-col gap-1 p-3">
      {NAV.map((n) => (
        <Link key={n.href} href={n.href} onClick={() => setOpen(false)}
          className={`flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium ${pathname === n.href || pathname.startsWith(n.href + "/") ? "bg-brand text-white" : "text-navy-100 hover:bg-white/10"}`}>
          <span className="w-5 text-center">{n.icon}</span>{n.label}
        </Link>
      ))}
      <button onClick={logout} className="mt-4 flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium text-navy-100 hover:bg-white/10 text-left">
        <span className="w-5 text-center">↩</span>Log out
      </button>
    </nav>
  );
  return (
    <>
      <header className="fixed inset-x-0 top-0 z-40 flex h-14 items-center justify-between bg-navy px-4 text-white lg:hidden">
        <span className="font-bold">MLT Pathshala <span className="text-xs font-normal opacity-70">Admin</span></span>
        <button onClick={() => setOpen(!open)} aria-label="Menu" className="rounded-md border border-white/30 px-3 py-1 text-lg">☰</button>
      </header>
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-60 flex-col bg-navy text-white lg:flex">
        <div className="px-5 py-5"><div className="text-lg font-bold leading-tight">MLT Pathshala</div><div className="text-xs opacity-70">Admin Dashboard</div></div>
        <div className="flex-1 overflow-y-auto">{links}</div>
        <div className="p-4 text-xs opacity-60">Same Firebase project as the Android student app.</div>
      </aside>
      {open && (
        <div className="fixed inset-0 z-50 bg-black/50 lg:hidden" onClick={() => setOpen(false)}>
          <aside className="absolute inset-y-0 left-0 w-60 bg-navy text-white" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between px-5 py-5"><span className="font-bold">MLT Pathshala</span><button onClick={() => setOpen(false)} aria-label="Close">✕</button></div>
            {links}
          </aside>
        </div>
      )}
    </>
  );
}
