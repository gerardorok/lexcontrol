"use client";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { X } from "lucide-react";
import { cn } from "@/lib/cn";
import { btn } from "./index";
import { CloseProvider } from "./form";

/** Ventana modal accesible (dialog nativo) con su botón disparador. */
export function Modal({ title, description, trigger, children, size = "md", triggerVariant = "primary", triggerClassName, defaultOpen = false }: {
  title: string; description?: string; trigger: ReactNode; children: ReactNode; size?: "sm" | "md" | "lg" | "xl";
  triggerVariant?: "primary" | "secondary" | "ghost" | "subtle" | "danger" | "none"; triggerClassName?: string; defaultOpen?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(defaultOpen);
  const close = useCallback(() => setOpen(false), []);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={cn(triggerVariant !== "none" && btn(triggerVariant as any, "md"), triggerClassName)}>{trigger}</button>
      <dialog ref={ref} onClose={close} onCancel={close}
        className={cn("m-auto w-[calc(100%-1.5rem)] rounded-xl border border-slate-200 bg-white p-0 shadow-2xl backdrop:bg-navy-950/40 backdrop:backdrop-blur-[2px]",
          { sm: "max-w-md", md: "max-w-xl", lg: "max-w-3xl", xl: "max-w-5xl" }[size])}>
        {open && (
          <div className="flex max-h-[90dvh] flex-col">
            <div className="flex items-start justify-between gap-4 border-b border-slate-100 px-5 py-4">
              <div>
                <h2 className="text-base font-semibold text-slate-900">{title}</h2>
                {description && <p className="mt-0.5 text-sm text-slate-500">{description}</p>}
              </div>
              <button type="button" onClick={close} className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600" aria-label="Cerrar"><X className="size-5" /></button>
            </div>
            <div className="overflow-y-auto px-5 py-4 text-left">
              <CloseProvider value={close}>{children}</CloseProvider>
            </div>
          </div>
        )}
      </dialog>
    </>
  );
}
