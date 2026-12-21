import Link from "next/link";
import { Plus } from "lucide-react";
import { requireContext } from "@/lib/context";
import { agreementsWithBalance, expenseList, financeSummary, incomeList, invoiceList, monthlySeries, profitability, type FinFilter } from "@/server/finance";
import { members, memberOptions, pickers, type SP } from "@/server/common";
import { Badge, Card, CardHeader, EmptyState, PageHeader, StatCard, Table, TBody, THead, Tabs } from "@/components/ui";
import { FilterBar, FilterDate, FilterSelect } from "@/components/ui/filters";
import { Modal } from "@/components/ui/modal";
import { ActionButton } from "@/components/ui/confirm";
import { ExpenseForm, FeeForm, IncomeForm, InvoiceForm } from "@/components/forms/finance-forms";
import { IncomeExpenseChart, NetFlowChart } from "@/components/charts";
import { createExpenseAction, createFeeAction, createIncomeAction, createInvoiceAction, setExpenseStatusAction, setFeeStatusAction, voidIncomeAction, voidInvoiceAction } from "@/actions/finance";
import { EXPENSE_CATEGORIES, EXPENSE_STATUSES, FEE_TYPES, INCOME_KINDS, PAYMENT_METHODS, label } from "@/lib/constants";
import { date, money } from "@/lib/format";
import { todayBogota } from "@/lib/terms/dates";
export const metadata = { title: "Finanzas" };

export default async function FinancePage({ searchParams }: { searchParams: SP }) {
  const ctx = await requireContext("finance.view");
  const sp = await searchParams;
  const tab = sp.tab ?? "resumen";
  const f: FinFilter = { from: sp.from || null, to: sp.to || null, client: sp.client || null, lawyer: sp.lawyer || null, matter: sp.matter || null };
  const qs = (t: string) => `?${new URLSearchParams({ ...Object.fromEntries(Object.entries(sp).filter(([k, v]) => v && k !== "tab") as [string, string][]), tab: t })}`;
  const data = await ctx.db(async (tx) => {
    const opts = { ...(await pickers(tx, ["clients", "matters"])), members: memberOptions(await members(tx)) };
    const summary = await financeSummary(tx, f);
    const agreements = ["resumen", "honorarios"].includes(tab) || ctx.can("finance.manage") ? await agreementsWithBalance(tx, f) : [];
    return {
      opts, summary, agreements,
      series: tab === "resumen" ? await monthlySeries(tx, f) : [],
      incomes: tab === "ingresos" ? await incomeList(tx, { ...f, kind: sp.kind, q: sp.q }) : [],
      expenses: tab === "gastos" ? await expenseList(tx, { ...f, category: sp.category, status: sp.status, q: sp.q }) : [],
      invoices: tab === "cobro" || ctx.can("finance.manage") ? await invoiceList(tx, f) : [],
      profit: tab === "rentabilidad" ? { matter: await profitability(tx, "matter", f), client: await profitability(tx, "client", f), lawyer: await profitability(tx, "lawyer", f) } : null,
    };
  });
  const s = data.summary;
  const manage = ctx.can("finance.manage");
  const agOpts = data.agreements.filter((a) => a.status === "vigente").map((a) => ({
    id: a.id, label: `${a.client_name} · ${a.description} (${money(a.agreed_amount)})`,
    installments: (a.installments ?? []).filter((q: any) => q.paid < q.amount).map((q: any) => ({ id: q.id, label: `Cuota ${q.number} · ${q.due_date} · ${money(q.amount - q.paid)} pendiente` })),
  }));
  const invOpts = data.invoices.filter((i) => i.status === "emitida" && i.paid < i.amount).map((i) => [i.id, `${i.code} · ${i.client_name} · ${money(i.amount - i.paid)}`] as [string, string]);
  const today = todayBogota();

  return (
    <>
      <PageHeader title="Finanzas" subtitle="Honorarios, ingresos, gastos, cartera y rentabilidad"
        actions={manage && <>
          <Modal title="Honorarios pactados" size="lg" trigger={<><Plus className="size-4" />Honorarios</>}><FeeForm action={createFeeAction} clients={data.opts.clients} matters={data.opts.matters} /></Modal>
          <Modal title="Registrar ingreso" size="lg" triggerVariant="secondary" trigger="Ingreso"><IncomeForm action={createIncomeAction} clients={data.opts.clients} matters={data.opts.matters} agreements={agOpts} invoices={invOpts} /></Modal>
          <Modal title="Registrar gasto" size="lg" triggerVariant="secondary" trigger="Gasto"><ExpenseForm action={createExpenseAction} clients={data.opts.clients} matters={data.opts.matters} members={data.opts.members} /></Modal>
          <Modal title="Cuenta de cobro" size="lg" triggerVariant="secondary" trigger="Cuenta de cobro"><InvoiceForm action={createInvoiceAction} clients={data.opts.clients} matters={data.opts.matters} agreements={agOpts} /></Modal>
        </>} />
      <Card className="mb-6">
        <FilterBar search={["ingresos", "gastos"].includes(tab)} placeholder="Concepto…">
          <FilterDate name="from" label="Desde" /><FilterDate name="to" label="Hasta" />
          <FilterSelect name="client" placeholder="Todos los clientes" options={data.opts.clients!} />
          <FilterSelect name="lawyer" placeholder="Todos los abogados" options={data.opts.members} />
          {tab === "ingresos" && <FilterSelect name="kind" placeholder="Tipo" options={INCOME_KINDS} />}
          {tab === "gastos" && <FilterSelect name="category" placeholder="Categoría" options={EXPENSE_CATEGORIES} />}
          {tab === "gastos" && <FilterSelect name="status" placeholder="Estado" options={EXPENSE_STATUSES} />}
        </FilterBar>
      </Card>
      <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4 xl:grid-cols-7">
        <StatCard label="Honorarios pactados" value={money(s.agreed)} hint={`${s.agreementsCount} acuerdos`} href={qs("honorarios")} />
        <StatCard label="Honorarios facturados" value={money(s.invoiced)} href={qs("cobro")} />
        <StatCard label="Honorarios recaudados" value={money(s.collected)} tone="green" href={qs("ingresos")} />
        <StatCard label="Saldo pendiente de cobro" value={money(s.pending)} hint="Pactado − recaudado" tone="amber" href={qs("honorarios")} />
        <StatCard label="Cartera vencida" value={money(s.overdue)} hint={`${s.overdueCount} cuota(s)/cuenta(s)`} tone="red" href={qs("honorarios")} />
        <StatCard label="Gastos pagados" value={money(s.expensesPaid)} hint={s.expensesPending ? `${money(s.expensesPending)} pendientes de pago` : undefined} href={qs("gastos")} />
        <StatCard label="Resultado neto de caja" value={money(s.netCash)} hint="Ingresos recibidos − gastos pagados" tone={s.netCash >= 0 ? "blue" : "red"} />
      </div>
      <Tabs active={tab} tabs={[
        { key: "resumen", label: "Flujo de caja", href: qs("resumen") }, { key: "honorarios", label: "Honorarios y cartera", href: qs("honorarios") },
        { key: "ingresos", label: "Ingresos", href: qs("ingresos") }, { key: "gastos", label: "Gastos", href: qs("gastos") },
        { key: "cobro", label: "Cuentas de cobro", href: qs("cobro") }, { key: "rentabilidad", label: "Rentabilidad", href: qs("rentabilidad") },
      ]} />

      {tab === "resumen" && (
        <div className="grid gap-6 xl:grid-cols-2">
          <Card><CardHeader title="Ingresos y gastos mensuales" subtitle="Dinero efectivamente recibido y pagado · últimos 12 meses" /><div className="p-5"><IncomeExpenseChart data={data.series} /></div></Card>
          <Card><CardHeader title="Flujo de caja neto" subtitle="Ingresos recaudados − gastos pagados, por mes" /><div className="p-5"><NetFlowChart data={data.series} /></div></Card>
          <Card className="xl:col-span-2"><CardHeader title="Detalle mensual" />
            <Table><THead><th className="th">Mes</th><th className="th text-right">Ingresos</th><th className="th text-right">Gastos</th><th className="th text-right">Neto</th></THead>
              <TBody>{data.series.map((r) => <tr key={r.month}><td className="td capitalize">{r.label}</td><td className="td text-right tabular-nums">{money(r.ingresos)}</td><td className="td text-right tabular-nums">{money(r.gastos)}</td><td className={`td text-right font-medium tabular-nums ${r.neto < 0 ? "text-rose-700" : ""}`}>{money(r.neto)}</td></tr>)}</TBody></Table>
          </Card>
        </div>
      )}

      {tab === "honorarios" && (
        <Card>{data.agreements.length === 0 ? <EmptyState title="Sin honorarios pactados" /> : (
          <Table><THead><th className="th">Cliente / expediente</th><th className="th">Acuerdo</th><th className="th text-right">Pactado</th><th className="th text-right">Facturado</th><th className="th text-right">Recaudado</th><th className="th text-right">Saldo</th><th className="th">Plan de pagos</th><th className="th"></th></THead>
            <TBody>{data.agreements.map((a) => {
              const inst = a.installments ?? [];
              const late = inst.filter((q: any) => q.paid < q.amount && q.due_date < today);
              return (
                <tr key={a.id} className={a.status === "anulado" ? "opacity-50" : ""}>
                  <td className="td">{a.client_name}{a.matter_code && <div><Link className="link font-mono text-xs" href={`/expedientes/${a.matter_id}?tab=finanzas`}>{a.matter_code}</Link></div>}</td>
                  <td className="td">{a.description}<div className="text-xs text-slate-500">{label(FEE_TYPES, a.fee_type)}{a.success_percent ? ` · ${a.success_percent}%` : ""} · {date(a.agreed_on)}</div>{a.status !== "vigente" && <Badge tone="zinc">{a.status}</Badge>}</td>
                  <td className="td text-right tabular-nums">{money(a.agreed_amount)}</td>
                  <td className="td text-right tabular-nums">{money(a.invoiced)}</td>
                  <td className="td text-right tabular-nums text-emerald-700">{money(a.paid)}</td>
                  <td className="td text-right font-semibold tabular-nums text-amber-700">{money(a.agreed_amount - a.paid)}</td>
                  <td className="td text-xs">{inst.length ? <>{inst.filter((q: any) => q.paid >= q.amount).length}/{inst.length} cuotas pagadas{late.length > 0 && <div className="font-medium text-rose-700">{late.length} vencida(s): {money(late.reduce((x: number, q: any) => x + q.amount - q.paid, 0))}</div>}</> : "—"}</td>
                  <td className="td">{manage && a.status === "vigente" && <ActionButton action={setFeeStatusAction} fields={{ id: a.id, status: "terminado" }} variant="ghost" confirm="¿Marcar el acuerdo como terminado?">Terminar</ActionButton>}</td>
                </tr>);
            })}</TBody></Table>)}
        </Card>
      )}

      {tab === "ingresos" && (
        <Card>{data.incomes.length === 0 ? <EmptyState title="Sin ingresos en el periodo" /> : (
          <Table><THead><th className="th">Fecha</th><th className="th">Concepto</th><th className="th">Cliente / expediente</th><th className="th">Tipo</th><th className="th">Medio</th><th className="th text-right">Valor</th><th className="th"></th></THead>
            <TBody>{data.incomes.map((i) => (
              <tr key={i.id} className={i.status === "anulado" ? "text-slate-400 line-through" : ""}>
                <td className="td whitespace-nowrap">{date(i.received_on)}</td>
                <td className="td">{i.concept}{(i.installment_number || i.invoice_code) && <div className="text-xs text-slate-500">{i.installment_number && `Cuota ${i.installment_number}`} {i.invoice_code}</div>}</td>
                <td className="td text-xs">{i.client_name}{i.matter_code && <div className="font-mono">{i.matter_code}</div>}</td>
                <td className="td text-xs">{label(INCOME_KINDS, i.kind)}</td><td className="td text-xs">{label(PAYMENT_METHODS, i.payment_method)}</td>
                <td className="td text-right tabular-nums">{money(i.amount)}</td>
                <td className="td"><div className="flex justify-end gap-2">{i.receipt_document_id && <Link className="link text-xs" href={`/documentos/${i.receipt_document_id}`}>Comprobante</Link>}
                  {manage && ctx.can("records.delete") && i.status === "recibido" && <ActionButton action={voidIncomeAction} fields={{ id: i.id }} variant="ghost" confirm="¿Anular este ingreso? Quedará registrado en la auditoría.">Anular</ActionButton>}</div></td>
              </tr>))}</TBody></Table>)}
        </Card>
      )}

      {tab === "gastos" && (
        <Card>{data.expenses.length === 0 ? <EmptyState title="Sin gastos en el periodo" /> : (
          <Table><THead><th className="th">Fecha</th><th className="th">Concepto</th><th className="th">Categoría</th><th className="th">Expediente</th><th className="th">Responsable</th><th className="th">Estado</th><th className="th text-right">Valor</th><th className="th"></th></THead>
            <TBody>{data.expenses.map((e) => (
              <tr key={e.id} className={e.status === "anulado" ? "text-slate-400 line-through" : ""}>
                <td className="td whitespace-nowrap">{date(e.spent_on)}</td><td className="td">{e.concept}{e.reimbursable && <div className="text-xs text-slate-500">Reembolsable</div>}</td>
                <td className="td text-xs">{label(EXPENSE_CATEGORIES, e.category)}</td><td className="td font-mono text-xs">{e.matter_code ?? "General"}</td>
                <td className="td text-xs">{e.responsible_name}</td>
                <td className="td"><Badge tone={e.status === "pagado" ? "green" : e.status === "pendiente" ? "amber" : "zinc"}>{label(EXPENSE_STATUSES, e.status)}</Badge></td>
                <td className="td text-right tabular-nums">{money(e.amount)}</td>
                <td className="td"><div className="flex justify-end gap-1">{e.receipt_document_id && <Link className="link text-xs" href={`/documentos/${e.receipt_document_id}`}>Comprobante</Link>}
                  {manage && e.status === "pendiente" && <ActionButton action={setExpenseStatusAction} fields={{ id: e.id, status: "pagado" }}>Marcar pagado</ActionButton>}
                  {manage && ctx.can("records.delete") && e.status !== "anulado" && <ActionButton action={setExpenseStatusAction} fields={{ id: e.id, status: "anulado" }} variant="ghost" confirm="¿Anular este gasto?">Anular</ActionButton>}</div></td>
              </tr>))}</TBody></Table>)}
        </Card>
      )}

      {tab === "cobro" && (
        <Card>{data.invoices.length === 0 ? <EmptyState title="Sin cuentas de cobro" /> : (
          <Table><THead><th className="th">Código</th><th className="th">Cliente</th><th className="th">Concepto</th><th className="th">Emisión</th><th className="th">Vence</th><th className="th text-right">Valor</th><th className="th text-right">Pagado</th><th className="th">Estado</th><th className="th"></th></THead>
            <TBody>{data.invoices.map((i) => {
              const paid = i.paid >= i.amount; const late = !paid && i.status === "emitida" && i.due_on && i.due_on < today;
              return (
                <tr key={i.id} className={i.status === "anulada" ? "text-slate-400 line-through" : ""}>
                  <td className="td font-mono text-xs">{i.code}{i.external_number && <div className="text-slate-500">FE {i.external_number}</div>}</td><td className="td">{i.client_name}</td><td className="td">{i.concept}</td>
                  <td className="td whitespace-nowrap">{date(i.issued_on)}</td><td className="td whitespace-nowrap">{date(i.due_on)}</td>
                  <td className="td text-right tabular-nums">{money(i.amount)}</td><td className="td text-right tabular-nums">{money(i.paid)}</td>
                  <td className="td">{i.status === "anulada" ? <Badge tone="zinc">Anulada</Badge> : paid ? <Badge tone="green">Pagada</Badge> : late ? <Badge tone="red">Vencida</Badge> : <Badge tone="amber">Por cobrar</Badge>}</td>
                  <td className="td">{manage && ctx.can("records.delete") && i.status === "emitida" && i.paid === 0 && <ActionButton action={voidInvoiceAction} fields={{ id: i.id }} variant="ghost" confirm="¿Anular esta cuenta de cobro?">Anular</ActionButton>}</td>
                </tr>);
            })}</TBody></Table>)}
        </Card>
      )}

      {tab === "rentabilidad" && data.profit && (
        <div className="space-y-6">
          {([["matter", "Rentabilidad por expediente"], ["client", "Rentabilidad por cliente"], ["lawyer", "Rentabilidad por abogado (responsable del expediente)"]] as const).map(([k, t]) => (
            <Card key={k}><CardHeader title={t} subtitle="Resultado = ingresos recibidos − gastos pagados. Saldo = pactado − honorarios recaudados." />
              {data.profit![k].length === 0 ? <EmptyState title="Sin movimientos" /> : (
                <Table><THead><th className="th">{k === "matter" ? "Expediente" : k === "client" ? "Cliente" : "Abogado"}</th><th className="th text-right">Pactado</th><th className="th text-right">Recaudado</th><th className="th text-right">Ingresos</th><th className="th text-right">Gastos</th><th className="th text-right">Resultado</th><th className="th text-right">Saldo por cobrar</th></THead>
                  <TBody>{data.profit![k].map((r: any) => (
                    <tr key={r.key}><td className="td">{k === "matter" ? <Link className="link" href={`/expedientes/${r.key}?tab=finanzas`}>{r.label}</Link> : k === "client" ? <Link className="link" href={`/clientes/${r.key}?tab=finanzas`}>{r.label}</Link> : r.label}</td>
                      <td className="td text-right tabular-nums">{money(r.agreed)}</td><td className="td text-right tabular-nums">{money(r.collected)}</td><td className="td text-right tabular-nums">{money(r.income)}</td>
                      <td className="td text-right tabular-nums">{money(r.expenses)}</td><td className={`td text-right font-semibold tabular-nums ${r.net < 0 ? "text-rose-700" : "text-navy-700"}`}>{money(r.net)}</td>
                      <td className="td text-right tabular-nums text-amber-700">{money(r.pending)}</td></tr>))}</TBody></Table>)}
            </Card>
          ))}
          <p className="text-xs text-slate-500">Exporte estos datos desde <Link className="link" href="/informes?type=rentabilidad">Informes</Link> en PDF o Excel.</p>
        </div>
      )}
    </>
  );
}
