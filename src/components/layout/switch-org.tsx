"use client";
import { useActionState, type ReactNode } from "react";
import type { ActionResult } from "@/lib/actions";
export function SwitchOrgButton({ action, orgId, children }: { action: (p: ActionResult, fd: FormData) => Promise<ActionResult>; orgId: string; children: ReactNode }) {
  const [, act] = useActionState(action, { ok: false });
  return (
    <form action={act}><input type="hidden" name="orgId" value={orgId} />
      <button className="flex w-full items-center gap-2 px-4 py-2 text-left text-sm hover:bg-slate-50">{children}</button>
    </form>
  );
}
