"use client";
import { useActionState, useContext, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, Calculator, CalendarCheck2 } from "lucide-react";
import { ErrorsProvider, Field, Grid, Input, Select, SubmitButton, Textarea, Checkbox, useCloseModal, useKeepSubmit, PendingProvider } from "@/components/ui/form";
import { btn } from "@/components/ui";
import { COUNT_TYPES, JURISDICTIONS, START_RULES, UNITS } from "@/lib/constants";
import { previewTermAction, saveDeadlineAction } from "@/actions/deadlines";
import type { ActionResult } from "@/lib/actions";
import type { TermResult } from "@/lib/terms/engine";
import { date } from "@/lib/format";

export interface RuleOpt { id: string; name: string; duration: number; unit: string; count_type: string; start_rule: string; extend_if_non_working: boolean; legal_basis: string | null; jurisdiction: string | null; requires_review: boolean }

export function DeadlineForm({ matterId, matters, proceedingId, rules, members, defaults = {} }: {
  matterId?: string; matters?: [string, string][]; proceedingId?: string; rules: RuleOpt[]; members: [string, string][];
  defaults?: { base_date?: string; action_type?: string; title?: string; jurisdiction?: string | null };
}) {
  const [preview, previewAct] = useActionState(previewTermAction, { ok: false } as ActionResult);
  const [saved, saveAct] = useActionState(saveDeadlineAction, { ok: false } as ActionResult);
  const { onSubmit, pending } = useKeepSubmit({ default: saveAct, preview: previewAct });
  const close = useCloseModal();
  const router = useRouter();
  const handled = useRef<ActionResult | null>(null);
  useEffect(() => { if (saved.ok && handled.current !== saved) { handled.current = saved; close?.(); router.refresh(); } }, [saved, close, router]);

  const [rule, setRule] = useState<RuleOpt | null>(null);
  const [v, setV] = useState({ duration: "", unit: "dias", count_type: "habiles", start_rule: "dia_siguiente", extend: true, legal_basis: "", jurisdiction: defaults.jurisdiction ?? "" });
  const [confirm, setConfirm] = useState(false);
  const pickRule = (id: string) => {
    const r = rules.find((x) => x.id === id) ?? null;
    setRule(r);
    if (r) setV({ duration: String(r.duration), unit: r.unit, count_type: r.count_type, start_rule: r.start_rule, extend: r.extend_if_non_working, legal_basis: r.legal_basis ?? "", jurisdiction: r.jurisdiction ?? v.jurisdiction });
  };
  const result = preview.ok ? (preview.data as unknown as TermResult) : null;
  const errors = { ...(preview.ok ? {} : preview.fieldErrors), ...saved.fieldErrors };
  const error = saved.error ?? (!preview.ok ? preview.error : undefined);

  return (
    <ErrorsProvider value={errors}><PendingProvider value={pending}>
      <form onSubmit={onSubmit} className="space-y-4" noValidate aria-busy={pending}>
        {error && <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-800">{error}</div>}
        {proceedingId && <input type="hidden" name="proceeding_id" value={proceedingId} />}
        {matterId ? <input type="hidden" name="matter_id" value={matterId} /> : (
          <Field name="matter_id" label="Expediente" required><Select name="matter_id" placeholder="Seleccione…" options={matters ?? []} /></Field>
        )}
        <Grid>
          <Field name="title" label="Título del término" required><Input name="title" defaultValue={defaults.title} placeholder="Ej. Recurso de reposición contra auto del 3 de marzo" /></Field>
          <Field name="action_type" label="Tipo de actuación"><Input name="action_type" defaultValue={defaults.action_type} /></Field>
        </Grid>
        <Field name="rule_id" label="Regla procesal aplicable" hint="Seleccione una regla configurada o defina el cómputo manualmente.">
          <select name="rule_id" className="input" value={rule?.id ?? ""} onChange={(e) => pickRule(e.target.value)}>
            <option value="">— Cómputo manual —</option>
            {rules.map((r) => <option key={r.id} value={r.id}>{r.name}{r.requires_review ? " (plantilla por verificar)" : ""}</option>)}
          </select>
        </Field>
        {rule?.requires_review && <p className="flex gap-2 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-900"><AlertTriangle className="size-4 shrink-0" />Esta regla es una plantilla de referencia aún no verificada por su organización. Confirme su vigencia y aplicabilidad.</p>}
        <Grid cols={3}>
          <Field name="notified_on" label="Fecha de notificación"><Input type="date" name="notified_on" defaultValue={defaults.base_date} /></Field>
          <Field name="base_date" label="Fecha desde la que corre" required hint="Normalmente la de notificación."><Input type="date" name="base_date" defaultValue={defaults.base_date} /></Field>
          <Field name="duration" label="Duración" required><Input name="duration" type="number" min={1} value={v.duration} onChange={(e) => setV({ ...v, duration: e.target.value })} /></Field>
        </Grid>
        <Grid cols={3}>
          <Field name="unit" label="Unidad" required><Select name="unit" value={v.unit} onChange={(e) => setV({ ...v, unit: e.target.value })} options={UNITS} /></Field>
          <Field name="count_type" label="Tipo de conteo" required><Select name="count_type" value={v.count_type} onChange={(e) => setV({ ...v, count_type: e.target.value })} options={COUNT_TYPES} /></Field>
          <Field name="start_rule" label="Inicio del cómputo" required><Select name="start_rule" value={v.start_rule} onChange={(e) => setV({ ...v, start_rule: e.target.value })} options={START_RULES} /></Field>
        </Grid>
        <Grid>
          <Field name="jurisdiction" label="Jurisdicción (para suspensiones específicas)"><Select name="jurisdiction" value={v.jurisdiction} onChange={(e) => setV({ ...v, jurisdiction: e.target.value })} placeholder="Todas" options={JURISDICTIONS} /></Field>
          <Field name="legal_basis" label="Norma o fundamento jurídico"><Input name="legal_basis" value={v.legal_basis} onChange={(e) => setV({ ...v, legal_basis: e.target.value })} /></Field>
        </Grid>
        <Checkbox name="extend" checked={v.extend} onChange={(e) => setV({ ...v, extend: e.target.checked })} label="Si vence en día no hábil, trasladar al siguiente día hábil" />
        <button type="submit" data-intent="preview" disabled={pending} className={btn("secondary")}><Calculator className="size-4" />Calcular fecha sugerida</button>

        {result && (
          <div className="space-y-3 rounded-lg border border-navy-700/20 bg-slate-50 p-4">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <p className="text-sm text-slate-600">Vencimiento sugerido</p>
              <p className="text-lg font-semibold text-navy-800">{date(result.dueDate, { weekday: "long", day: "numeric", month: "long", year: "numeric" })}</p>
            </div>
            <ul className="list-disc space-y-1 pl-5 text-xs text-slate-600">{result.explanation.map((e, i) => <li key={i}>{e}</li>)}</ul>
            {result.skipped.length > 0 && (
              <details className="text-xs text-slate-600"><summary className="cursor-pointer font-medium">Días no computados ({result.skipped.length})</summary>
                <ul className="mt-2 max-h-40 space-y-0.5 overflow-y-auto">{result.skipped.map((s, i) => <li key={i}><span className="font-mono">{s.date}</span> — {s.reason}</li>)}</ul>
              </details>
            )}
            <ul className="space-y-1">{result.warnings.map((w, i) => <li key={i} className="flex gap-2 text-xs text-amber-900"><AlertTriangle className="mt-0.5 size-3.5 shrink-0" />{w}</li>)}</ul>
          </div>
        )}

        <Grid>
          <Field name="responsible_id" label="Responsable"><Select name="responsible_id" placeholder="Yo mismo" options={members} /></Field>
          <Field name="notes" label="Observaciones"><Textarea rows={1} name="notes" /></Field>
        </Grid>
        <div className="space-y-3 rounded-lg border border-slate-200 p-4">
          <Checkbox name="confirm" checked={confirm} onChange={(e) => setConfirm(e.target.checked)} label={<span className="font-medium">Confirmar la fecha de vencimiento ahora</span>} />
          {confirm && (
            <>
              <Field name="due_date" label="Fecha de vencimiento confirmada" required hint="Puede ajustarla si el cómputo del caso concreto lo exige.">
                <Input type="date" name="due_date" key={result?.dueDate} defaultValue={result?.dueDate} />
              </Field>
              <Field name="verified"><Checkbox name="verified" label="Verifiqué la norma aplicable, la forma de notificación y el calendario del despacho." /></Field>
            </>
          )}
          {!confirm && <p className="text-xs text-slate-500">Se guardará como <b>por confirmar</b>: aparecerá en alertas con la fecha sugerida hasta que una persona la confirme.</p>}
        </div>
        <div className="flex justify-end gap-2 border-t border-slate-100 pt-4">
          {close && <button type="button" onClick={close} className={btn("secondary")}>Cancelar</button>}
          <SubmitButton><CalendarCheck2 className="size-4" />Guardar término</SubmitButton>
        </div>
      </form>
    </PendingProvider></ErrorsProvider>
  );
}

export function ConfirmDeadlineForm({ id, suggested, action }: { id: string; suggested: string | null; action: (p: ActionResult, fd: FormData) => Promise<ActionResult> }) {
  const [state, act] = useActionState(action, { ok: false } as ActionResult);
  const { onSubmit, pending } = useKeepSubmit({ default: act });
  const close = useCloseModal();
  const router = useRouter();
  useEffect(() => { if (state.ok) { close?.(); router.refresh(); } }, [state, close, router]);
  return (
    <ErrorsProvider value={state.fieldErrors}><PendingProvider value={pending}>
      <form onSubmit={onSubmit} className="space-y-4" noValidate>
        {state.error && <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-800">{state.error}</div>}
        <input type="hidden" name="id" value={id} />
        <Field name="due_date" label="Fecha de vencimiento confirmada" required hint={suggested ? `Fecha sugerida por el cálculo: ${suggested}` : undefined}><Input type="date" name="due_date" defaultValue={suggested ?? ""} /></Field>
        <Field name="notes" label="Observaciones"><Textarea name="notes" rows={2} /></Field>
        <Field name="verified"><Checkbox name="verified" label="Verifiqué la norma aplicable, la forma de notificación y el calendario del despacho." /></Field>
        <div className="flex justify-end"><SubmitButton>Confirmar vencimiento</SubmitButton></div>
      </form>
    </PendingProvider></ErrorsProvider>
  );
}
