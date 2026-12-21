import Link from "next/link";
import { requireContext } from "@/lib/context";
import { rows } from "@/lib/db";
import { Card, CardHeader, EmptyState, PageHeader } from "@/components/ui";
import type { SP } from "@/server/common";
export const metadata = { title: "Búsqueda" };

export default async function SearchPage({ searchParams }: { searchParams: SP }) {
  const ctx = await requireContext();
  const q = ((await searchParams).q ?? "").trim().slice(0, 100);
  const groups = q.length < 2 ? [] : await ctx.db(async (tx) => {
    const like = `%${q}%`;
    const out: { title: string; items: { href: string; title: string; sub: string }[] }[] = [];
    if (ctx.can("clients.view")) out.push({ title: "Clientes", items: (await rows<any>(tx, `SELECT id, code, full_name, id_number FROM clients WHERE deleted_at IS NULL AND (full_name ILIKE $1 OR id_number ILIKE $1 OR code ILIKE $1 OR email ILIKE $1) ORDER BY full_name LIMIT 10`, [like])).map((r) => ({ href: `/clientes/${r.id}`, title: r.full_name, sub: `${r.code} · ${r.id_number}` })) });
    out.push({ title: "Casos", items: (await rows<any>(tx, `SELECT k.id, k.code, k.title, c.full_name FROM cases k JOIN clients c ON c.id = k.client_id WHERE k.deleted_at IS NULL AND app_can_see_case(k.id) AND (k.title ILIKE $1 OR k.code ILIKE $1 OR k.description ILIKE $1) LIMIT 10`, [like])).map((r) => ({ href: `/casos/${r.id}`, title: r.title, sub: `${r.code} · ${r.full_name}` })) });
    out.push({ title: "Expedientes", items: (await rows<any>(tx, `SELECT m.id, m.code, m.filing_number, m.authority, k.title FROM matters m JOIN cases k ON k.id = m.case_id WHERE m.deleted_at IS NULL AND app_can_see_matter(m.id) AND (m.code ILIKE $1 OR m.filing_number ILIKE $1 OR m.plaintiff ILIKE $1 OR m.defendant ILIKE $1 OR m.authority ILIKE $1) LIMIT 10`, [like])).map((r) => ({ href: `/expedientes/${r.id}`, title: `${r.code} · ${r.title}`, sub: [r.filing_number, r.authority].filter(Boolean).join(" · ") })) });
    out.push({ title: "Actuaciones", items: (await rows<any>(tx, `SELECT p.matter_id, p.action_type, p.description, p.occurred_on, m.code FROM proceedings p JOIN matters m ON m.id = p.matter_id WHERE p.deleted_at IS NULL AND app_can_see_matter(m.id) AND (p.description ILIKE $1 OR p.action_type ILIKE $1) ORDER BY p.occurred_on DESC LIMIT 10`, [like])).map((r) => ({ href: `/expedientes/${r.matter_id}?tab=actuaciones`, title: `${r.action_type} (${r.code})`, sub: String(r.description).slice(0, 120) })) });
    out.push({ title: "Tareas", items: (await rows<any>(tx, `SELECT id, code, title FROM tasks t WHERE deleted_at IS NULL AND app_can_see_matter(t.matter_id) AND (title ILIKE $1 OR code ILIKE $1) LIMIT 10`, [like])).map((r) => ({ href: `/tareas/${r.id}`, title: r.title, sub: r.code })) });
    if (ctx.can("documents.view")) out.push({ title: "Documentos", items: (await rows<any>(tx, `SELECT d.id, d.title, d.category FROM documents d WHERE d.deleted_at IS NULL AND app_can_see_matter(d.matter_id) AND (d.title ILIKE $1 OR d.description ILIKE $1 OR array_to_string(d.tags,' ') ILIKE $1) LIMIT 10`, [like])).map((r) => ({ href: `/documentos/${r.id}`, title: r.title, sub: r.category })) });
    return out.filter((g) => g.items.length);
  });
  return (
    <>
      <PageHeader title="Búsqueda global" subtitle={q ? `Resultados para “${q}”` : "Escriba al menos 2 caracteres en el buscador superior."} />
      {q.length >= 2 && groups.length === 0 && <Card><EmptyState title="Sin resultados" description="Pruebe con un código (EXP-2026-001), un radicado, un nombre o una identificación." /></Card>}
      <div className="grid gap-6 lg:grid-cols-2">
        {groups.map((g) => (
          <Card key={g.title}><CardHeader title={`${g.title} (${g.items.length})`} />
            <ul className="divide-y divide-slate-100">{g.items.map((i, k) => <li key={k}><Link href={i.href} className="block px-5 py-2.5 hover:bg-slate-50"><span className="block text-sm font-medium text-navy-700">{i.title}</span><span className="block truncate text-xs text-slate-500">{i.sub}</span></Link></li>)}</ul>
          </Card>
        ))}
      </div>
    </>
  );
}
