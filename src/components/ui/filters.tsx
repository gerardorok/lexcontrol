"use client";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState, useTransition, type ReactNode } from "react";
import { Search, X, Loader2 } from "lucide-react";

/** Barra de filtros que sincroniza con la URL (filtros compartibles y persistentes). */
export function FilterBar({ children, search = true, placeholder = "Buscar…" }: { children?: ReactNode; search?: boolean; placeholder?: string }) {
  const sp = useSearchParams();
  const router = useRouter();
  const path = usePathname();
  const [pending, start] = useTransition();
  const [q, setQ] = useState(sp.get("q") ?? "");
  const push = (k: string, v: string) => {
    const n = new URLSearchParams(sp.toString());
    if (v) n.set(k, v); else n.delete(k);
    n.delete("page");
    start(() => router.replace(`${path}?${n}`, { scroll: false }));
  };
  useEffect(() => {
    if ((sp.get("q") ?? "") === q) return;
    const t = setTimeout(() => push("q", q), 300);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q]);
  const hasFilters = [...sp.keys()].some((k) => !["sort", "dir", "view", "tab", "page"].includes(k));
  return (
    <div className="no-print flex flex-col gap-2 border-b border-slate-100 p-3 sm:flex-row sm:flex-wrap sm:items-center">
      {search && (
        <div className="relative sm:w-72">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={placeholder} className="input pl-8" aria-label="Buscar" />
        </div>
      )}
      <FilterCtx push={push} get={(k) => sp.get(k) ?? ""}>{children}</FilterCtx>
      <div className="flex items-center gap-2 sm:ml-auto">
        {pending && <Loader2 className="size-4 animate-spin text-slate-400" />}
        {hasFilters && (
          <button type="button" onClick={() => { setQ(""); start(() => router.replace(path)); }} className="inline-flex items-center gap-1 text-xs text-slate-500 hover:text-slate-800">
            <X className="size-3" />Limpiar filtros
          </button>
        )}
      </div>
    </div>
  );
}

import { createContext, useContext } from "react";
const Ctx = createContext<{ push: (k: string, v: string) => void; get: (k: string) => string } | null>(null);
function FilterCtx({ children, ...v }: { children: ReactNode; push: (k: string, v: string) => void; get: (k: string) => string }) {
  return <Ctx.Provider value={v}>{children}</Ctx.Provider>;
}

export function FilterSelect({ name, options, placeholder }: { name: string; options: readonly (readonly [string, string])[]; placeholder: string }) {
  const c = useContext(Ctx)!;
  return (
    <select aria-label={placeholder} value={c.get(name)} onChange={(e) => c.push(name, e.target.value)} className="input sm:w-auto">
      <option value="">{placeholder}</option>
      {options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
    </select>
  );
}
export function FilterDate({ name, label }: { name: string; label: string }) {
  const c = useContext(Ctx)!;
  return (
    <label className="flex items-center gap-1.5 text-xs text-slate-500">
      {label}
      <input type="date" value={c.get(name)} onChange={(e) => c.push(name, e.target.value)} className="input w-auto py-1.5" />
    </label>
  );
}
