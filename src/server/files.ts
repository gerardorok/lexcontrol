import "server-only";
import { createHash, randomUUID } from "node:crypto";
import { ALLOWED_FILES, MAX_FILE_MB } from "@/lib/constants";
import { UserError } from "@/lib/actions";
import { storage } from "@/lib/storage";

export interface StoredFile { storageKey: string; originalName: string; mimeType: string; size: number; sha256: string }

/** Valida tipo por extensión Y firma binaria, tamaño, y guarda el archivo. */
export async function storeUpload(orgId: string, file: File): Promise<StoredFile> {
  if (!file || typeof file === "string" || file.size === 0) throw new UserError("Seleccione un archivo.");
  if (file.size > MAX_FILE_MB * 1024 * 1024) throw new UserError(`El archivo supera ${MAX_FILE_MB} MB.`);
  const ext = file.name.split(".").pop()?.toLowerCase() ?? "";
  const spec = ALLOWED_FILES[ext];
  if (!spec) throw new UserError("Tipo de archivo no admitido. Use PDF, DOCX, XLSX, JPG o PNG.");
  const buf = Buffer.from(await file.arrayBuffer());
  if (!spec.magic.every((b, i) => buf[i] === b)) throw new UserError("El contenido del archivo no corresponde a su extensión.");
  const sha256 = createHash("sha256").update(buf).digest("hex");
  const key = `${orgId}/${new Date().getFullYear()}/${randomUUID()}.${ext}`;
  await storage().put(key, buf);
  const originalName = file.name.replace(/[\\/\x00-\x1f]/g, "_").slice(0, 200);
  return { storageKey: key, originalName, mimeType: spec.mime, size: file.size, sha256 };
}
