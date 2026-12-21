"use client";
import { createContext, useActionState, useContext, useEffect, useRef, useTransition, type FormEvent, type ReactNode, type ComponentProps } from "react";
import { useFormStatus } from "react-dom";
import { useRouter } from "next/navigation";
import { Loader2, AlertCircle, CheckCircle2 } from "lucide-react";
import { cn } from "@/lib/cn";
import { btn } from "./index";
import type { ActionResult } from "@/lib/actions";

type Action = (prev: ActionResult, fd: FormData) => Promise<ActionResult>;
const ErrCtx = createContext<Record<string, string> | undefined>(undefined);
export const ErrorsProvider = ErrCtx.Provider;
const CloseCtx = createContext<(() => void) | null>(null);
export const CloseProvider = CloseCtx.Provider;
export const useCloseModal = () => useContext(CloseCtx);
const PendingCtx = createContext<boolean | null>(null);
export const PendingProvider = PendingCtx.Provider;

/**
 * Envía un formulario a una o varias acciones SIN el reinicio automático que React 19
 * aplica a `<form action>`: si la validación falla, el usuario conserva lo que escribió.
 * El botón que envía puede elegir la acción con `data-intent="<clave>"`.
 */
export function useKeepSubmit(actions: Record<string, (fd: FormData) => void>) {
  const [pending, start] = useTransition();
  const onSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (pending) return;
    const submitter = (e.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null;
    const fd = new FormData(e.currentTarget, submitter ?? undefined);
    const fn = actions[submitter?.dataset.intent ?? "default"] ?? actions.default;
    start(() => fn(fd));
  };
  return { onSubmit, pending };
}

/**
 * Formulario conectado a una Server Action con validación y mensajes.
 * - onSuccess "close": cierra el modal contenedor y refresca.
 * - onSuccess "reset": limpia el formulario.
 */
export function ActionForm({ action, children, className, onSuccess = "close", successMessage, id }: {
  action: Action; children: ReactNode; className?: string; onSuccess?: "close" | "reset" | "none"; successMessage?: string; id?: string;
}) {
  const [state, formAction] = useActionState(action, { ok: false } as ActionResult);
  const close = useContext(CloseCtx);
  const router = useRouter();
  const ref = useRef<HTMLFormElement>(null);
  const handled = useRef<ActionResult | null>(null);
  const { onSubmit, pending } = useKeepSubmit({ default: formAction });
  useEffect(() => {
    if (state.ok && handled.current !== state) {
      handled.current = state;
      if (onSuccess === "close") close?.();
      if (onSuccess === "reset") ref.current?.reset();
      router.refresh();
    }
  }, [state, onSuccess, close, router]);
  return (
    <ErrCtx.Provider value={state.fieldErrors}><PendingCtx.Provider value={pending}>
      <form ref={ref} onSubmit={onSubmit} className={cn("space-y-4", className)} noValidate id={id} aria-busy={pending}>
        {state.error && (
          <div role="alert" className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-800">
            <AlertCircle className="mt-0.5 size-4 shrink-0" />{state.error}
          </div>
        )}
        {state.ok && (state.message || successMessage) && onSuccess !== "close" && (
          <div role="status" className="flex items-start gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
            <CheckCircle2 className="mt-0.5 size-4 shrink-0" />{state.message || successMessage}
          </div>
        )}
        {children}
      </form>
    </PendingCtx.Provider></ErrCtx.Provider>
  );
}

export function Field({ name, label, hint, required, children, className }: { name?: string; label?: string; hint?: ReactNode; required?: boolean; children: ReactNode; className?: string }) {
  const errs = useContext(ErrCtx);
  const err = name ? errs?.[name] : undefined;
  return (
    <div className={className}>
      {label && <label htmlFor={name} className="label">{label}{required && <span className="text-rose-500"> *</span>}</label>}
      <div className={err ? "[&_.input]:border-rose-400" : ""}>{children}</div>
      {err ? <p className="mt-1 text-xs text-rose-600">{err}</p> : hint ? <p className="mt-1 text-xs text-slate-500">{hint}</p> : null}
    </div>
  );
}

export function Input({ className, ...p }: ComponentProps<"input">) {
  return <input id={p.name} {...p} className={cn("input", className)} />;
}
export function Textarea({ className, ...p }: ComponentProps<"textarea">) {
  return <textarea id={p.name} rows={3} {...p} className={cn("input", className)} />;
}
export function Select({ className, options, placeholder, ...p }: ComponentProps<"select"> & { options: readonly (readonly [string, string])[] | string[]; placeholder?: string }) {
  return (
    <select id={p.name} {...p} className={cn("input pr-8", className)}>
      {placeholder !== undefined && <option value="">{placeholder}</option>}
      {options.map((o) => {
        const [v, l] = typeof o === "string" ? [o, o] : o;
        return <option key={v} value={v}>{l}</option>;
      })}
    </select>
  );
}
export function Checkbox({ label, ...p }: ComponentProps<"input"> & { label: ReactNode }) {
  return (
    <label className="flex items-start gap-2 text-sm text-slate-700">
      <input type="checkbox" {...p} className="mt-0.5 size-4 rounded border-slate-300 text-navy-600" />
      <span>{label}</span>
    </label>
  );
}

export function SubmitButton({ children, variant = "primary", className, intent }: { children: ReactNode; variant?: "primary" | "danger" | "secondary"; className?: string; intent?: string }) {
  const status = useFormStatus();
  const pending = useContext(PendingCtx) ?? status.pending;
  return (
    <button type="submit" disabled={pending} data-intent={intent} className={cn(btn(variant), className)}>
      {pending && <Loader2 className="size-4 animate-spin" />}{children}
    </button>
  );
}

export function FormActions({ children }: { children: ReactNode }) {
  const close = useContext(CloseCtx);
  return (
    <div className="flex flex-col-reverse gap-2 border-t border-slate-100 pt-4 sm:flex-row sm:justify-end">
      {close && <button type="button" className={btn("secondary")} onClick={close}>Cancelar</button>}
      {children}
    </div>
  );
}

export function Grid({ children, cols = 2 }: { children: ReactNode; cols?: 2 | 3 | 4 }) {
  return <div className={cn("grid gap-4", cols === 2 && "sm:grid-cols-2", cols === 3 && "sm:grid-cols-3", cols === 4 && "sm:grid-cols-2 lg:grid-cols-4")}>{children}</div>;
}
