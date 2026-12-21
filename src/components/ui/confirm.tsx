"use client";
import { useActionState, useEffect, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { useFormStatus } from "react-dom";
import { Loader2 } from "lucide-react";
import { cn } from "@/lib/cn";
import { btn } from "./index";
import type { ActionResult } from "@/lib/actions";

/** Botón de acción directa (con confirmación opcional) ligado a una Server Action. */
export function ActionButton({ action, fields, children, confirm, variant = "secondary", size = "sm", className, title }: {
  action: (prev: ActionResult, fd: FormData) => Promise<ActionResult>;
  fields: Record<string, string>; children: ReactNode; confirm?: string;
  variant?: "primary" | "secondary" | "ghost" | "danger" | "subtle"; size?: "sm" | "md"; className?: string; title?: string;
}) {
  const [state, act] = useActionState(action, { ok: false } as ActionResult);
  const router = useRouter();
  useEffect(() => { if (state.ok) router.refresh(); else if (state.error) alert(state.error); }, [state, router]);
  return (
    <form action={act} className="inline" onSubmit={(e) => { if (confirm && !window.confirm(confirm)) e.preventDefault(); }}>
      {Object.entries(fields).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
      <Inner variant={variant} size={size} className={className} title={title}>{children}</Inner>
    </form>
  );
}
function Inner({ children, variant, size, className, title }: any) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending} title={title} className={cn(btn(variant, size), className)}>
      {pending && <Loader2 className="size-3.5 animate-spin" />}{children}
    </button>
  );
}
