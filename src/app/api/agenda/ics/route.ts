import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth/session";
import { requireContext } from "@/lib/context";
import { listDeadlines, listEvents } from "@/server/legal";
import { addDays, todayBogota } from "@/lib/terms/dates";

const esc = (s: string) => s.replace(/\\/g, "\\\\").replace(/[,;]/g, (m) => "\\" + m).replace(/\r?\n/g, "\\n");
const stamp = (d: Date) => d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");

/** Exporta la agenda del usuario (eventos y términos) en formato iCalendar. */
export async function GET() {
  if (!(await getSession())) return new NextResponse("No autenticado", { status: 401 });
  const ctx = await requireContext();
  const from = addDays(todayBogota(), -30);
  const { events, deadlines } = await ctx.db(async (tx) => ({
    events: await listEvents(tx, { from: new Date(`${from}T00:00:00-05:00`).toISOString() }),
    deadlines: await listDeadlines(tx, { open: "1", from }),
  }));
  const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//LEXCONTROL//Agenda//ES", "CALSCALE:GREGORIAN", `X-WR-CALNAME:LEXCONTROL - ${esc(ctx.org.name)}`];
  for (const e of events) {
    if (e.status === "cancelado") continue;
    lines.push("BEGIN:VEVENT", `UID:${e.id}@lexcontrol`, `DTSTAMP:${stamp(new Date())}`,
      e.all_day ? `DTSTART;VALUE=DATE:${new Intl.DateTimeFormat("en-CA", { timeZone: "America/Bogota" }).format(e.starts_at).replace(/-/g, "")}` : `DTSTART:${stamp(e.starts_at)}`,
      ...(e.ends_at && !e.all_day ? [`DTEND:${stamp(e.ends_at)}`] : []),
      `SUMMARY:${esc(e.title)}${e.matter_code ? ` (${e.matter_code})` : ""}`, ...(e.location ? [`LOCATION:${esc(e.location)}`] : []),
      ...(e.virtual_link ? [`URL:${e.virtual_link}`] : []), "END:VEVENT");
  }
  for (const d of deadlines) {
    const day = (d.due_date ?? d.computed_due_date).replace(/-/g, "");
    lines.push("BEGIN:VEVENT", `UID:deadline-${d.id}@lexcontrol`, `DTSTAMP:${stamp(new Date())}`, `DTSTART;VALUE=DATE:${day}`,
      `SUMMARY:${d.status === "por_confirmar" ? "[POR CONFIRMAR] " : ""}Vence: ${esc(d.title)} (${d.matter_code})`,
      "BEGIN:VALARM", "TRIGGER:-P1D", "ACTION:DISPLAY", "DESCRIPTION:Vencimiento procesal", "END:VALARM", "END:VEVENT");
  }
  lines.push("END:VCALENDAR");
  return new NextResponse(lines.join("\r\n"), { headers: { "Content-Type": "text/calendar; charset=utf-8", "Content-Disposition": 'attachment; filename="lexcontrol-agenda.ics"', "Cache-Control": "no-store" } });
}
