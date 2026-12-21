import Link from "next/link";
import type { ReactNode, ComponentProps } from "react";
import { cn } from "@/lib/cn";
import { ChevronRight, Inbox, ArrowUpDown, ArrowUp, ArrowDown } from "lucide-react";

type Variant = "primary" | "secondary" | "ghost" | "danger" | "subtle";
const variants: Record<Variant, string> = {
  primary: "bg-navy-700 text-white hover:bg-navy-800 shadow-xs",
  secondary: "bg-white text-slate-700 border border-slate-300 hover:bg-slate-50 shadow-xs",
  ghost: "text-slate-600 hover:bg-slate-100",
  danger: "bg-rose-600 text-white hover:bg-rose-700 shadow-xs",
  subtle: "bg-slate-100 text-navy-700 hover:bg-slate-200",
};
export const btn = (v: Variant = "primary", size: "sm" | "md" = "md") =>
  cn(
    "inline-flex items-center justify-center gap-1.5 rounded-lg font-medium transition-colors disabled:opacity-50 disabled:pointer-events-none whitespace-nowrap",
    size === "sm" ? "px-2.5 py-1.5 text-xs" : "px-3.5 py-2 text-sm",
    variants[v],
  );

export function Button({ variant = "primary", size = "md", className, ...p }: ComponentProps<"button"> & { variant?: Variant; size?: "sm" | "md" }) {
  return <button {...p} className={cn(btn(variant, size), className)} />;
}
export function LinkButton({ variant = "primary", size = "md", className, ...p }: ComponentProps<typeof Link> & { variant?: Variant; size?: "sm" | "md" }) {
  return <Link {...p} className={cn(btn(variant, size), className)} />;
}

export function Card({ className, children, ...p }: ComponentProps<"div">) {
  return <div {...p} className={cn("card", className)}>{children}</div>;
}
export function CardHeader({ title, subtitle, actions, className }: { title: ReactNode; subtitle?: ReactNode; actions?: ReactNode; className?: string }) {
  return (
    <div className={cn("flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 px-5 py-3.5", className)}>
      <div>
        <h3 className="text-sm font-semibold text-slate-900">{title}</h3>
        {subtitle && <p className="mt-0.5 text-xs text-slate-500">{subtitle}</p>}
      </div>
      {actions && <div className="flex items-center gap-2">{actions}</div>}
    </div>
  );
}

export type Tone = "slate" | "blue" | "green" | "amber" | "red" | "violet" | "navy" | "zinc" | "sky" | "indigo" | "cyan" | "orange" | "teal" | "rose" | "emerald";
const tones: Record<string, string> = {
  slate: "bg-slate-100 text-slate-700 ring-slate-200",
  zinc: "bg-zinc-100 text-zinc-600 ring-zinc-200",
  blue: "bg-blue-50 text-blue-700 ring-blue-200",
  sky: "bg-sky-50 text-sky-700 ring-sky-200",
  indigo: "bg-indigo-50 text-indigo-700 ring-indigo-200",
  cyan: "bg-cyan-50 text-cyan-700 ring-cyan-200",
  navy: "bg-navy-900/5 text-navy-700 ring-navy-700/20",
  green: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  emerald: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  teal: "bg-teal-50 text-teal-700 ring-teal-200",
  amber: "bg-amber-50 text-amber-800 ring-amber-200",
  orange: "bg-orange-50 text-orange-700 ring-orange-200",
  red: "bg-rose-50 text-rose-700 ring-rose-200",
  rose: "bg-rose-50 text-rose-700 ring-rose-200",
  violet: "bg-violet-50 text-violet-700 ring-violet-200",
};
export function Badge({ tone = "slate", children, className, dot }: { tone?: Tone | string; children: ReactNode; className?: string; dot?: boolean }) {
  return (
    <span className={cn("inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-medium ring-1 ring-inset whitespace-nowrap", tones[tone] ?? tones.slate, className)}>
      {dot && <span className="size-1.5 rounded-full bg-current" />}
      {children}
    </span>
  );
}

export function PageHeader({ title, subtitle, actions, crumbs }: { title: ReactNode; subtitle?: ReactNode; actions?: ReactNode; crumbs?: { href?: string; label: string }[] }) {
  return (
    <div className="mb-6">
      {crumbs && (
        <nav className="mb-2 flex flex-wrap items-center gap-1 text-xs text-slate-500">
          {crumbs.map((c, i) => (
            <span key={i} className="flex items-center gap-1">
              {i > 0 && <ChevronRight className="size-3" />}
              {c.href ? <Link href={c.href} className="hover:text-navy-700">{c.label}</Link> : <span className="text-slate-700">{c.label}</span>}
            </span>
          ))}
        </nav>
      )}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-xl font-semibold tracking-tight text-slate-900 sm:text-2xl">{title}</h1>
          {subtitle && <p className="mt-1 text-sm text-slate-500">{subtitle}</p>}
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </div>
    </div>
  );
}

export function EmptyState({ title, description, action }: { title: string; description?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center px-6 py-12 text-center">
      <div className="mb-3 rounded-full bg-slate-100 p-3 text-slate-400"><Inbox className="size-5" /></div>
      <p className="text-sm font-medium text-slate-700">{title}</p>
      {description && <p className="mt-1 max-w-sm text-sm text-slate-500">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function Table({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className={cn("overflow-x-auto", className)}>
      <table className="min-w-full divide-y divide-slate-100">{children}</table>
    </div>
  );
}
export function THead({ children }: { children: ReactNode }) {
  return <thead className="bg-slate-50/70"><tr>{children}</tr></thead>;
}
export function TBody({ children }: { children: ReactNode }) {
  return <tbody className="divide-y divide-slate-100">{children}</tbody>;
}

/** Encabezado ordenable: genera enlace con ?sort=&dir= conservando filtros. */
export function SortTh({ label, col, params, className }: { label: string; col: string; params: Record<string, string | undefined>; className?: string }) {
  const active = params.sort === col;
  const dir = active && params.dir === "asc" ? "desc" : "asc";
  const q = new URLSearchParams(Object.entries({ ...params, sort: col, dir, page: undefined }).filter(([, v]) => v) as [string, string][]);
  const Icon = !active ? ArrowUpDown : params.dir === "asc" ? ArrowUp : ArrowDown;
  return (
    <th className={cn("th", className)}>
      <Link href={`?${q}`} className={cn("inline-flex items-center gap-1 hover:text-slate-800", active && "text-slate-800")}>
        {label}<Icon className="size-3" />
      </Link>
    </th>
  );
}

export function StatCard({ label, value, hint, href, tone = "slate", icon }: { label: string; value: ReactNode; hint?: ReactNode; href?: string; tone?: "slate" | "green" | "amber" | "red" | "blue"; icon?: ReactNode }) {
  const accent = { slate: "text-slate-400", green: "text-emerald-500", amber: "text-amber-500", red: "text-rose-500", blue: "text-navy-500" }[tone];
  const inner = (
    <div className="card h-full p-4 transition hover:border-slate-300 hover:shadow-sm">
      <div className="flex items-start justify-between gap-2">
        <p className="text-xs font-medium text-slate-500">{label}</p>
        {icon && <span className={accent}>{icon}</span>}
      </div>
      <p className="mt-2 text-2xl font-semibold tracking-tight text-slate-900 tabular-nums">{value}</p>
      {hint && <p className="mt-1 text-xs text-slate-500">{hint}</p>}
    </div>
  );
  return href ? <Link href={href} className="block">{inner}</Link> : inner;
}

export function Tabs({ tabs, active }: { tabs: { key: string; label: string; href: string; count?: number }[]; active: string }) {
  return (
    <div className="no-print mb-5 overflow-x-auto border-b border-slate-200">
      <nav className="-mb-px flex min-w-max gap-1">
        {tabs.map((t) => (
          <Link key={t.key} href={t.href} scroll={false}
            className={cn("border-b-2 px-3 py-2.5 text-sm font-medium transition-colors",
              t.key === active ? "border-navy-600 text-navy-700" : "border-transparent text-slate-500 hover:border-slate-300 hover:text-slate-700")}>
            {t.label}
            {t.count !== undefined && <span className="ml-1.5 rounded-full bg-slate-100 px-1.5 py-0.5 text-[10px] text-slate-600">{t.count}</span>}
          </Link>
        ))}
      </nav>
    </div>
  );
}

export function DL({ items, cols = 2 }: { items: [string, ReactNode][]; cols?: 1 | 2 | 3 }) {
  return (
    <dl className={cn("grid gap-x-6 gap-y-4", cols === 3 ? "sm:grid-cols-3" : cols === 2 ? "sm:grid-cols-2" : "")}>
      {items.map(([k, v]) => (
        <div key={k} className="min-w-0">
          <dt className="text-xs font-medium text-slate-500">{k}</dt>
          <dd className="mt-0.5 break-words text-sm text-slate-800">{v === null || v === undefined || v === "" ? "—" : v}</dd>
        </div>
      ))}
    </dl>
  );
}

export function Pagination({ page, pageSize, total, params }: { page: number; pageSize: number; total: number; params: Record<string, string | undefined> }) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  if (pages <= 1) return <div className="px-4 py-3 text-xs text-slate-500">{total} registro{total === 1 ? "" : "s"}</div>;
  const href = (p: number) => `?${new URLSearchParams(Object.entries({ ...params, page: String(p) }).filter(([, v]) => v) as [string, string][])}`;
  return (
    <div className="flex items-center justify-between border-t border-slate-100 px-4 py-3 text-xs text-slate-500">
      <span>{total} registros · página {page} de {pages}</span>
      <div className="flex gap-1">
        {page > 1 && <Link className={btn("secondary", "sm")} href={href(page - 1)}>Anterior</Link>}
        {page < pages && <Link className={btn("secondary", "sm")} href={href(page + 1)}>Siguiente</Link>}
      </div>
    </div>
  );
}

export function Alert({ tone = "amber", title, children }: { tone?: "amber" | "red" | "blue" | "green"; title?: string; children: ReactNode }) {
  const t = { amber: "bg-amber-50 border-amber-200 text-amber-900", red: "bg-rose-50 border-rose-200 text-rose-900", blue: "bg-sky-50 border-sky-200 text-sky-900", green: "bg-emerald-50 border-emerald-200 text-emerald-900" }[tone];
  return (
    <div className={cn("rounded-lg border px-4 py-3 text-sm", t)}>
      {title && <p className="font-semibold">{title}</p>}
      <div className={title ? "mt-1" : ""}>{children}</div>
    </div>
  );
}

export function DemoBadge({ show }: { show: boolean }) {
  return show ? <Badge tone="violet" className="ml-1">DEMO</Badge> : null;
}
