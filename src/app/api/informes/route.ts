import { NextResponse, type NextRequest } from "next/server";
import ExcelJS from "exceljs";
import PDFDocument from "pdfkit";
import { getSession } from "@/lib/auth/session";
import { requireContext } from "@/lib/context";
import { buildReport, type Report } from "@/server/reports";
import { isValidISO } from "@/lib/terms/dates";

const cop = new Intl.NumberFormat("es-CO", { style: "currency", currency: "COP", maximumFractionDigits: 0 });
const fmt = (v: any, t?: string) => v === null || v === undefined || v === "" ? "" : t === "money" ? cop.format(Number(v)) : t === "date" ? String(v).slice(0, 10) : String(v);

export async function GET(req: NextRequest) {
  if (!(await getSession())) return new NextResponse("No autenticado", { status: 401 });
  const ctx = await requireContext();
  if (!ctx.can("reports.view")) return new NextResponse("Sin permiso", { status: 403 });
  const p = req.nextUrl.searchParams;
  const uuid = (k: string) => (/^[0-9a-f-]{36}$/i.test(p.get(k) ?? "") ? p.get(k)! : undefined);
  const d = (k: string) => (isValidISO(p.get(k) ?? "") ? p.get(k)! : undefined);
  const f = { from: d("from"), to: d("to"), client: uuid("client"), lawyer: uuid("lawyer"), matter: uuid("matter"), status: uuid("status"), specialty: p.get("specialty")?.slice(0, 80) || undefined };
  let report: Report;
  try { report = await buildReport(ctx, p.get("type") ?? "", f); } catch (e: any) { return new NextResponse(e.message, { status: /Sin permiso/.test(e.message) ? 403 : 400 }); }
  const stamp = new Date().toISOString().slice(0, 10);
  const name = `${report.title.toLowerCase().normalize("NFD").replace(/[^a-z0-9]+/g, "-")}-${stamp}`;
  const filterText = [f.from && `desde ${f.from}`, f.to && `hasta ${f.to}`].filter(Boolean).join(" ");

  if (p.get("format") === "xlsx") {
    const wb = new ExcelJS.Workbook();
    wb.creator = "LEXCONTROL";
    const ws = wb.addWorksheet(report.title.slice(0, 30));
    ws.addRow([`${ctx.org.name} — ${report.title}`]).font = { bold: true, size: 14 };
    ws.addRow([`Generado el ${new Date().toLocaleString("es-CO", { timeZone: "America/Bogota" })} por ${ctx.user.fullName}${filterText ? ` · ${filterText}` : ""}`]);
    if (report.note) ws.addRow([report.note]);
    ws.addRow([]);
    const header = ws.addRow(report.columns.map((c) => c.label));
    header.eachCell((c) => { c.font = { bold: true, color: { argb: "FFFFFFFF" } }; c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF13264B" } }; });
    for (const r of report.rows) {
      const row = ws.addRow(report.columns.map((c) => c.type === "money" || c.type === "number" ? (r[c.key] === null ? null : Number(r[c.key])) : c.type === "date" ? (r[c.key] ? String(r[c.key]).slice(0, 10) : null) : r[c.key] ?? ""));
      report.columns.forEach((c, i) => { if (c.type === "money") row.getCell(i + 1).numFmt = '"$"#,##0'; });
    }
    if (report.totals) {
      const t = ws.addRow(report.columns.map((c, i) => (i === 0 ? "TOTAL" : report.totals![c.key] ?? null)));
      t.font = { bold: true };
      report.columns.forEach((c, i) => { if (c.type === "money") t.getCell(i + 1).numFmt = '"$"#,##0'; });
    }
    report.columns.forEach((c, i) => { ws.getColumn(i + 1).width = c.type === "money" ? 18 : c.type === "date" ? 13 : 26; });
    const buf = await wb.xlsx.writeBuffer();
    return new NextResponse(new Uint8Array(buf as ArrayBuffer), { headers: { "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "Content-Disposition": `attachment; filename="${name}.xlsx"`, "Cache-Control": "no-store" } });
  }

  // PDF
  const doc = new PDFDocument({ size: "LETTER", layout: report.columns.length > 6 ? "landscape" : "portrait", margin: 36, info: { Title: report.title, Author: "LEXCONTROL" } });
  const chunks: Buffer[] = [];
  doc.on("data", (c: Buffer) => chunks.push(c));
  const done = new Promise<Buffer>((res) => doc.on("end", () => res(Buffer.concat(chunks))));
  const W = doc.page.width - 72;
  doc.fillColor("#13264b").font("Helvetica-Bold").fontSize(16).text("LEXCONTROL", { continued: true }).fillColor("#64748b").font("Helvetica").fontSize(10).text(`   ${ctx.org.name}`);
  doc.moveDown(0.4).fillColor("#0f172a").font("Helvetica-Bold").fontSize(13).text(report.title);
  doc.font("Helvetica").fontSize(8).fillColor("#64748b").text(`Generado el ${new Date().toLocaleString("es-CO", { timeZone: "America/Bogota" })} por ${ctx.user.fullName}${filterText ? ` · ${filterText}` : ""} · ${report.rows.length} registros`);
  if (report.note) doc.text(report.note);
  doc.moveDown(0.8);
  const weights = report.columns.map((c) => (c.type === "money" ? 1.1 : c.type === "date" || c.type === "number" ? 0.8 : 1.5));
  const tw = weights.reduce((a, b) => a + b, 0);
  const widths = weights.map((w) => (w / tw) * W);
  const drawRow = (vals: string[], opts: { bold?: boolean; fill?: string; color?: string }) => {
    doc.font(opts.bold ? "Helvetica-Bold" : "Helvetica").fontSize(7.5);
    const h = Math.max(14, ...vals.map((v, i) => doc.heightOfString(v, { width: widths[i] - 6 }) + 6));
    if (doc.y + h > doc.page.height - 40) doc.addPage();
    const y = doc.y; let x = 36;
    if (opts.fill) doc.rect(36, y, W, h).fill(opts.fill);
    vals.forEach((v, i) => {
      const right = ["money", "number"].includes(report.columns[i].type ?? "");
      doc.fillColor(opts.color ?? "#1e293b").text(v, x + 3, y + 3, { width: widths[i] - 6, align: right ? "right" : "left" });
      x += widths[i];
    });
    doc.moveTo(36, y + h).lineTo(36 + W, y + h).strokeColor("#e2e8f0").lineWidth(0.5).stroke();
    doc.x = 36; doc.y = y + h;
  };
  drawRow(report.columns.map((c) => c.label), { bold: true, fill: "#13264b", color: "#ffffff" });
  report.rows.forEach((r, i) => drawRow(report.columns.map((c) => fmt(r[c.key], c.type)), { fill: i % 2 ? "#f8fafc" : undefined }));
  if (report.totals) drawRow(report.columns.map((c, i) => (i === 0 ? "TOTAL" : report.totals![c.key] !== undefined ? fmt(report.totals![c.key], c.type) : "")), { bold: true, fill: "#e2e8f0" });
  if (!report.rows.length) doc.moveDown().fontSize(9).fillColor("#64748b").text("Sin registros para los filtros seleccionados.");
  doc.end();
  const pdf = await done;
  return new NextResponse(new Uint8Array(pdf), { headers: { "Content-Type": "application/pdf", "Content-Disposition": `attachment; filename="${name}.pdf"`, "Cache-Control": "no-store" } });
}
