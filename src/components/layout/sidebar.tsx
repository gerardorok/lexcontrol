"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { LayoutDashboard, Users, Briefcase, FolderOpen, CalendarDays, Timer, ListChecks, FileText, Wallet, BarChart3, Settings, ShieldCheck, Menu, X } from "lucide-react";
import { Logo } from "@/components/brand/logo";
import { cn } from "@/lib/cn";

const ICONS = { LayoutDashboard, Users, Briefcase, FolderOpen, CalendarDays, Timer, ListChecks, FileText, Wallet, BarChart3, Settings, ShieldCheck };
export type NavItem = { href: string; label: string; icon: keyof typeof ICONS; group?: string };

export function Sidebar({ items, orgName }: { items: NavItem[]; orgName: string }) {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  useEffect(() => setOpen(false), [path]);
  const nav = (
    <nav className="flex-1 space-y-5 overflow-y-auto px-3 py-4">
      {Array.from(new Set(items.map((i) => i.group ?? ""))).map((g) => (
        <div key={g}>
          {g && <p className="mb-1.5 px-3 text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500">{g}</p>}
          <ul className="space-y-0.5">
            {items.filter((i) => (i.group ?? "") === g).map((i) => {
              const Icon = ICONS[i.icon];
              const active = path === i.href || path.startsWith(i.href + "/");
              return (
                <li key={i.href}>
                  <Link href={i.href} className={cn("flex items-center gap-3 rounded-lg px-3 py-2 text-sm transition-colors",
                    active ? "bg-white/10 font-medium text-white" : "text-slate-300 hover:bg-white/5 hover:text-white")}>
                    <Icon className={cn("size-4", active ? "text-accent" : "text-slate-400")} />{i.label}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
  const shell = (
    <div className="flex h-full flex-col bg-navy-900">
      <div className="flex h-16 items-center justify-between border-b border-white/10 px-5">
        <Link href="/dashboard"><Logo dark /></Link>
        <button className="lg:hidden text-slate-300" onClick={() => setOpen(false)} aria-label="Cerrar menú"><X className="size-5" /></button>
      </div>
      {nav}
      <div className="border-t border-white/10 px-5 py-3 text-[11px] text-slate-400 truncate" title={orgName}>{orgName}</div>
    </div>
  );
  return (
    <>
      <button className="fixed left-3 top-3.5 z-40 rounded-lg p-1.5 text-slate-600 hover:bg-slate-100 lg:hidden" onClick={() => setOpen(true)} aria-label="Abrir menú">
        <Menu className="size-5" />
      </button>
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 lg:block">{shell}</aside>
      {open && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div className="absolute inset-0 bg-navy-950/50" onClick={() => setOpen(false)} />
          <aside className="absolute inset-y-0 left-0 w-72 max-w-[85%] shadow-xl">{shell}</aside>
        </div>
      )}
    </>
  );
}
