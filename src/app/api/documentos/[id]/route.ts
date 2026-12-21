import { NextResponse, type NextRequest } from "next/server";
import { getSession } from "@/lib/auth/session";
import { requireContext } from "@/lib/context";
import { one } from "@/lib/db";
import { storage } from "@/lib/storage";

/** Descarga/vista previa autenticada. Nunca hay enlaces públicos a archivos. */
export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  if (!(await getSession())) return new NextResponse("No autenticado", { status: 401 });
  const ctx = await requireContext();
  if (!ctx.can("documents.view")) return new NextResponse("Sin permiso", { status: 403 });
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return new NextResponse("No encontrado", { status: 404 });
  const version = Number(req.nextUrl.searchParams.get("v")) || null;
  const row = await ctx.db((tx) => one<any>(tx, `SELECT v.storage_key, v.original_name, v.mime_type FROM documents d
      JOIN document_versions v ON v.document_id = d.id AND v.version = coalesce($2, d.current_version)
     WHERE d.id = $1 AND d.deleted_at IS NULL AND app_can_see_matter(d.matter_id)`, [id, version]));
  if (!row) return new NextResponse("No encontrado", { status: 404 });
  const buf = await storage().get(row.storage_key);
  const inline = req.nextUrl.searchParams.get("inline") === "1" && /^(application\/pdf|image\/)/.test(row.mime_type);
  return new NextResponse(new Uint8Array(buf), {
    headers: {
      "Content-Type": row.mime_type,
      "Content-Length": String(buf.length),
      "Content-Disposition": `${inline ? "inline" : "attachment"}; filename*=UTF-8''${encodeURIComponent(row.original_name)}`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
