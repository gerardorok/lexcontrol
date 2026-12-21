"use client";
import { useState } from "react";
import { ActionForm, Checkbox, Field, FormActions, Grid, Input, Select, SubmitButton, Textarea } from "@/components/ui/form";
import { DOC_CATEGORIES, EVENT_CATEGORIES, EVENT_STATUSES, PRIORITIES, PROCEEDING_TYPES, TASK_STATUSES } from "@/lib/constants";
import { todayBogota } from "@/lib/terms/dates";
import { MAX_FILE_MB } from "@/lib/constants";
import type { ActionResult } from "@/lib/actions";
type Act = (p: ActionResult, fd: FormData) => Promise<ActionResult>;
type Opts = [string, string][];

export function ProceedingForm({ action, matterId, defaults = {} }: { action: Act; matterId: string; defaults?: Record<string, any> }) {
  return (
    <ActionForm action={action}>
      <input type="hidden" name="matter_id" value={matterId} />
      <Grid>
        <Field name="occurred_on" label="Fecha de la actuación" required><Input type="date" name="occurred_on" defaultValue={defaults.occurred_on ?? todayBogota()} max={todayBogota()} /></Field>
        <Field name="action_type" label="Tipo de actuación" required>
          <Input name="action_type" list="proc-types" defaultValue={defaults.action_type} />
          <datalist id="proc-types">{PROCEEDING_TYPES.map((t) => <option key={t} value={t} />)}</datalist>
        </Field>
      </Grid>
      <Field name="description" label="Descripción" required><Textarea name="description" rows={4} defaultValue={defaults.description} /></Field>
      <Grid>
        <Field name="authority" label="Autoridad que la emite"><Input name="authority" defaultValue={defaults.authority} /></Field>
        <Field name="notified_on" label="Fecha de notificación"><Input type="date" name="notified_on" defaultValue={defaults.notified_on ?? ""} /></Field>
      </Grid>
      <Field name="notes" label="Observaciones"><Textarea name="notes" defaultValue={defaults.notes} /></Field>
      <p className="text-xs text-slate-500">Registrar la actuación no crea términos automáticamente. Desde la cronología puede generar un término, tarea, evento o documento relacionado.</p>
      <FormActions><SubmitButton>Guardar actuación</SubmitButton></FormActions>
    </ActionForm>
  );
}

export function EventForm({ action, defaults = {}, matters, members, matterId }: { action: Act; defaults?: Record<string, any>; matters?: Opts; members: Opts; matterId?: string }) {
  const [allDay, setAllDay] = useState<boolean>(!!defaults.all_day);
  return (
    <ActionForm action={action}>
      {["task_id", "proceeding_id", "deadline_id"].map((k) => defaults[k] ? <input key={k} type="hidden" name={k} value={defaults[k]} /> : null)}
      <Field name="title" label="Título" required><Input name="title" defaultValue={defaults.title} /></Field>
      <Grid cols={3}>
        <Field name="category" label="Categoría" required><Select name="category" defaultValue={defaults.category ?? "audiencia"} options={EVENT_CATEGORIES} /></Field>
        <Field name="priority" label="Prioridad" required><Select name="priority" defaultValue={defaults.priority ?? "media"} options={PRIORITIES} /></Field>
        <Field name="status" label="Estado" required><Select name="status" defaultValue={defaults.status ?? "programado"} options={EVENT_STATUSES} /></Field>
      </Grid>
      <Grid cols={3}>
        <Field name="date" label="Fecha" required><Input type="date" name="date" defaultValue={defaults.date ?? todayBogota()} /></Field>
        {!allDay && <Field name="start_time" label="Hora de inicio" required><Input type="time" name="start_time" defaultValue={defaults.start_time ?? "08:00"} /></Field>}
        {!allDay && <Field name="end_time" label="Hora de finalización"><Input type="time" name="end_time" defaultValue={defaults.end_time ?? ""} /></Field>}
      </Grid>
      <Checkbox name="all_day" checked={allDay} onChange={(e) => setAllDay(e.target.checked)} label="Todo el día" />
      <Grid>
        {matterId ? <input type="hidden" name="matter_id" value={matterId} /> :
          <Field name="matter_id" label="Expediente relacionado"><Select name="matter_id" defaultValue={defaults.matter_id ?? ""} placeholder="General (sin expediente)" options={matters ?? []} /></Field>}
        <Field name="responsible_id" label="Responsable"><Select name="responsible_id" defaultValue={defaults.responsible_id ?? ""} placeholder="Sin asignar" options={members} /></Field>
      </Grid>
      <Grid>
        <Field name="location" label="Ubicación"><Input name="location" defaultValue={defaults.location} placeholder="Ej. Sala 3, Palacio de Justicia" /></Field>
        <Field name="virtual_link" label="Enlace virtual"><Input name="virtual_link" type="url" defaultValue={defaults.virtual_link} placeholder="https://…" /></Field>
      </Grid>
      <Field name="description" label="Descripción"><Textarea name="description" defaultValue={defaults.description} /></Field>
      <Field name="notes" label="Observaciones"><Textarea name="notes" rows={2} defaultValue={defaults.notes} /></Field>
      <FormActions><SubmitButton>Guardar evento</SubmitButton></FormActions>
    </ActionForm>
  );
}

export function TaskForm({ action, defaults = {}, matters, cases, members, matterId }: { action: Act; defaults?: Record<string, any>; matters?: Opts; cases?: Opts; members: Opts; matterId?: string }) {
  return (
    <ActionForm action={action}>
      {defaults.proceeding_id && <input type="hidden" name="proceeding_id" value={defaults.proceeding_id} />}
      <Field name="title" label="Nombre de la tarea" required><Input name="title" defaultValue={defaults.title} placeholder="Ej. Elaborar contestación de la demanda" /></Field>
      <Field name="description" label="Descripción"><Textarea name="description" defaultValue={defaults.description} /></Field>
      <Grid cols={3}>
        <Field name="responsible_id" label="Responsable"><Select name="responsible_id" defaultValue={defaults.responsible_id ?? ""} placeholder="Yo mismo" options={members} /></Field>
        <Field name="due_date" label="Fecha límite"><Input type="date" name="due_date" defaultValue={defaults.due_date ?? ""} /></Field>
        <Field name="priority" label="Prioridad" required><Select name="priority" defaultValue={defaults.priority ?? "media"} options={PRIORITIES} /></Field>
      </Grid>
      {matterId ? <input type="hidden" name="matter_id" value={matterId} /> : (
        <Grid>
          <Field name="matter_id" label="Expediente relacionado" hint="Déjelo vacío para una tarea general."><Select name="matter_id" defaultValue={defaults.matter_id ?? ""} placeholder="Ninguno" options={matters ?? []} /></Field>
          <Field name="case_id" label="Caso relacionado"><Select name="case_id" defaultValue={defaults.case_id ?? ""} placeholder="Ninguno" options={cases ?? []} /></Field>
        </Grid>
      )}
      <Grid>
        <Field name="status" label="Estado" required><Select name="status" defaultValue={defaults.status ?? "pendiente"} options={TASK_STATUSES} /></Field>
        <Field name="notes" label="Observaciones"><Input name="notes" defaultValue={defaults.notes} /></Field>
      </Grid>
      <FormActions><SubmitButton>Guardar tarea</SubmitButton></FormActions>
    </ActionForm>
  );
}

export function DocumentForm({ action, defaults = {}, links, edit }: { action: Act; defaults?: Record<string, any>; links?: { clients?: Opts; matters?: Opts }; edit?: boolean }) {
  return (
    <ActionForm action={action}>
      {["client_id", "case_id", "matter_id", "proceeding_id", "task_id"].map((k) => defaults[k] && !(links?.matters && k === "matter_id") && !(links?.clients && k === "client_id") ? <input key={k} type="hidden" name={k} value={defaults[k]} /> : null)}
      {!edit && (
        <Field name="file" label="Archivo" required hint={`PDF, DOCX, XLSX, JPG o PNG. Máximo ${MAX_FILE_MB} MB.`}>
          <input type="file" name="file" required accept=".pdf,.docx,.xlsx,.jpg,.jpeg,.png" className="block w-full text-sm text-slate-600 file:mr-3 file:rounded-lg file:border-0 file:bg-slate-100 file:px-3 file:py-2 file:text-sm file:font-medium file:text-navy-700 hover:file:bg-slate-200" />
        </Field>
      )}
      <Field name="title" label="Título" required><Input name="title" defaultValue={defaults.title} /></Field>
      <Grid>
        <Field name="category" label="Clasificación" required><Select name="category" defaultValue={defaults.category ?? "otro"} options={DOC_CATEGORIES} /></Field>
        <Field name="tags" label="Etiquetas" hint="Separadas por comas."><Input name="tags" defaultValue={(defaults.tags ?? []).join(", ")} /></Field>
      </Grid>
      {links && (
        <Grid>
          {links.matters && <Field name="matter_id" label="Expediente"><Select name="matter_id" defaultValue={defaults.matter_id ?? ""} placeholder="Ninguno" options={links.matters} /></Field>}
          {links.clients && <Field name="client_id" label="Cliente" hint="Si elige expediente, el cliente se toma de él."><Select name="client_id" defaultValue={defaults.client_id ?? ""} placeholder="Ninguno" options={links.clients} /></Field>}
        </Grid>
      )}
      <Field name="description" label="Descripción"><Textarea name="description" defaultValue={defaults.description} /></Field>
      <FormActions><SubmitButton>{edit ? "Guardar cambios" : "Cargar documento"}</SubmitButton></FormActions>
    </ActionForm>
  );
}

export function VersionForm({ action, id }: { action: Act; id: string }) {
  return (
    <ActionForm action={action}>
      <input type="hidden" name="id" value={id} />
      <Field name="file" label="Nuevo archivo" required><input type="file" name="file" required accept=".pdf,.docx,.xlsx,.jpg,.jpeg,.png" className="block w-full text-sm" /></Field>
      <Field name="note" label="Nota de la versión"><Input name="note" placeholder="Ej. Versión radicada con firma" /></Field>
      <FormActions><SubmitButton>Cargar versión</SubmitButton></FormActions>
    </ActionForm>
  );
}
