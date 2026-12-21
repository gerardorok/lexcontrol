/**
 * Datos de DEMOSTRACIÓN claramente identificados (organización is_demo = true
 * y todos los registros con is_demo = true). No sustituyen funcionalidad real.
 * Uso: npm run db:demo   → usuario demo@lexcontrol.test / Demo2026lex
 */
import { Pool } from "pg";
import PDFDocument from "pdfkit";
import { createHash, randomUUID } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { loadEnv } from "./env";
import { hashPassword } from "../src/lib/auth/password";
import { bootstrapOrganization } from "../src/server/org-bootstrap";
import { calculateTerm } from "../src/lib/terms/engine";
import { addDays, todayBogota, addMonths } from "../src/lib/terms/dates";

loadEnv();
const pool = new Pool({ connectionString: process.env.DATABASE_URL });
const EMAIL = "demo@lexcontrol.test", PASS = process.env.DEMO_PASSWORD || "Demo2026lex";

async function pdf(text: string): Promise<Buffer> {
  const doc = new PDFDocument({ size: "LETTER", margin: 60 });
  const chunks: Buffer[] = [];
  doc.on("data", (c: Buffer) => chunks.push(c));
  const done = new Promise<Buffer>((r) => doc.on("end", () => r(Buffer.concat(chunks))));
  doc.fontSize(9).fillColor("#b91c1c").text("DOCUMENTO DE DEMOSTRACIÓN — SIN VALOR JURÍDICO", { align: "center" }).moveDown();
  doc.fontSize(12).fillColor("#000").text(text);
  doc.end();
  return done;
}

async function main() {
  const c = await pool.connect();
  const exists = await c.query("SELECT id FROM users WHERE email = $1", [EMAIL]);
  if (exists.rowCount) { console.log("La organización demo ya existe. Usuario:", EMAIL); process.exit(0); }
  const { rows: [u] } = await c.query("INSERT INTO users(email, full_name, password_hash) VALUES ($1,'Laura Gómez (demo)',$2) RETURNING id", [EMAIL, await hashPassword(PASS)]);
  const { rows: [u2] } = await c.query("INSERT INTO users(email, full_name, password_hash) VALUES ('andres.demo@lexcontrol.test','Andrés Rojas (demo)',$1) RETURNING id", [await hashPassword(PASS)]);
  const { rows: [u3] } = await c.query("INSERT INTO users(email, full_name, password_hash) VALUES ('camila.demo@lexcontrol.test','Camila Torres (demo)',$1) RETURNING id", [await hashPassword(PASS)]);
  const { rows: [o] } = await c.query("SELECT create_organization($1,'Gómez & Asociados — DEMO','900000000-0','Bogotá', true) AS id", [u.id]);
  const org = o.id as string;
  await c.query("BEGIN");
  await c.query("SELECT set_config('app.org_id',$1,true), set_config('app.user_id',$2,true), set_config('app.scope_all','1',true)", [org, u.id]);
  const q = (sql: string, p: unknown[] = []) => c.query(sql, p).then((r) => r.rows);
  await bootstrapOrganization(c, org, u.id);
  const role = async (k: string) => (await q("SELECT id FROM roles WHERE key=$1", [k]))[0].id;
  await q("INSERT INTO memberships(organization_id,user_id,role_id) VALUES ($1,$2,$3),($1,$4,$5)", [org, u2.id, await role("abogado"), u3.id, await role("asistente")]);
  const st = Object.fromEntries((await q("SELECT id, name FROM matter_statuses")).map((r: any) => [r.name, r.id]));
  const today = todayBogota();

  const clients = [
    ["natural", "María Fernanda López Ruiz", "CC", "52123456", "Bogotá", "Bogotá D.C.", null],
    ["juridica", "Transportes del Norte S.A.S.", "NIT", "901234567", "Barranquilla", "Atlántico", "Jorge Pérez"],
    ["natural", "Carlos Andrés Mejía", "CC", "80987654", "Medellín", "Antioquia", null],
    ["juridica", "Constructora Andina S.A.", "NIT", "830555444", "Bogotá", "Bogotá D.C.", "Patricia Ríos"],
    ["natural", "Luz Marina Cárdenas", "CC", "41222333", "Cali", "Valle del Cauca", null],
  ];
  const cl: string[] = [];
  for (const x of clients) cl.push((await q(`INSERT INTO clients(organization_id, person_type, full_name, id_type, id_number, city, department, legal_rep_name, phone, email, is_demo, created_by)
    VALUES ($1,$2,$3,$4,$5,$6,$7,$8,'3000000000',$9,true,$10) RETURNING id`, [org, ...x, `contacto${cl.length + 1}@ejemplo.test`, u.id]))[0].id);

  const cases: [number, string, string, string][] = [
    [0, "Responsabilidad civil por accidente de tránsito", "Civil", u.id], [1, "Proceso laboral — reintegro de conductor", "Laboral", u2.id],
    [2, "Sucesión intestada familia Mejía", "Familia", u2.id], [3, "Nulidad de resolución sancionatoria", "Administrativo", u.id],
    [4, "Acción de tutela — derecho a la salud", "Constitucional", u.id], [1, "Cobro ejecutivo de facturas", "Comercial", u2.id],
  ];
  const ks: string[] = [];
  for (const [ci, t, sp, r] of cases) ks.push((await q(`INSERT INTO cases(organization_id, client_id, title, specialty, responsible_id, opened_at, is_demo, created_by) VALUES ($1,$2,$3,$4,$5,$6,true,$7) RETURNING id`,
    [org, cl[ci], t, sp, r, addDays(today, -200 + ks.length * 20), u.id]))[0].id);

  const matters: [number, string, string, string, string, string, string][] = [
    [0, "judicial", "Ordinaria", "Civil", "Verbal", "Juzgado 12 Civil del Circuito de Bogotá", "En trámite"],
    [0, "extrajudicial", "Otra", "Civil", "Conciliación", "Centro de Conciliación Cámara de Comercio", "Terminado"],
    [1, "judicial", "Ordinaria", "Laboral", "Ordinario laboral de primera instancia", "Juzgado 5 Laboral del Circuito de Barranquilla", "En audiencia"],
    [2, "judicial", "Ordinaria", "Familia", "Sucesión", "Juzgado 3 de Familia de Medellín", "Admitido"],
    [3, "administrativo", "Administrativa (no judicial)", "Administrativo", "Recurso de reposición", "Superintendencia de Transporte", "Pendiente de decisión"],
    [3, "judicial", "Contencioso administrativa", "Administrativo", "Nulidad y restablecimiento del derecho", "Tribunal Administrativo de Cundinamarca", "En preparación"],
    [4, "judicial", "Constitucional", "Constitucional", "Acción de tutela", "Juzgado 8 Penal Municipal de Cali", "Segunda instancia"],
    [5, "judicial", "Ordinaria", "Comercial", "Ejecutivo singular", "Juzgado 2 Civil Municipal de Barranquilla", "En ejecución"],
  ];
  const ms: { id: string; jur: string; resp: string }[] = [];
  for (const [ki, type, jur, sp, pt, auth, status] of matters) {
    const resp = cases[ki][3];
    const id = (await q(`INSERT INTO matters(organization_id, case_id, matter_type, jurisdiction, specialty, process_type, authority, filing_number, plaintiff, defendant, filed_at, admitted_at, amount, status_id, responsible_id, is_demo, created_by)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,true,$16) RETURNING id`,
      [org, ks[ki], type, jur, sp, pt, auth, type === "judicial" ? `110013103012202600${100 + ms.length}00` : null, clients[cases[ki][0]][1], "Contraparte de demostración",
       addDays(today, -150 + ms.length * 10), type === "judicial" ? addDays(today, -130 + ms.length * 10) : null, (ms.length + 1) * 25_000_000, st[status], resp, u.id]))[0].id;
    ms.push({ id, jur, resp });
  }
  await q("INSERT INTO matter_assignees(organization_id, matter_id, user_id) VALUES ($1,$2,$3)", [org, ms[0].id, u3.id]);

  const nw = (await q("SELECT to_char(date_from,'YYYY-MM-DD') date_from, to_char(date_to,'YYYY-MM-DD') date_to, kind, applies_to, jurisdiction, description FROM non_working_days")) as any[];
  const procs: [number, number, string, string][] = [
    [0, -120, "Auto admisorio", "Se admite la demanda y se ordena correr traslado al demandado."],
    [0, -40, "Auto de trámite", "Se fija fecha para audiencia inicial (art. 372 CGP)."],
    [0, -3, "Auto interlocutorio", "Se niega solicitud de medida cautelar. Notificado por estado."],
    [2, -60, "Audiencia", "Se realizó audiencia de conciliación, decisión de excepciones y fijación del litigio."],
    [3, -10, "Notificación personal", "Notificación personal por mensaje de datos al heredero."],
    [6, -6, "Fallo de tutela", "El juzgado niega el amparo. Se notifica al accionante."],
    [7, -20, "Auto que libra mandamiento de pago", "Se libra mandamiento de pago por las facturas aportadas."],
  ];
  for (const [mi, off, type, desc] of procs) {
    const p = (await q(`INSERT INTO proceedings(organization_id, matter_id, occurred_on, action_type, description, notified_on, is_demo, created_by) VALUES ($1,$2,$3,$4,$5,$3,true,$6) RETURNING id`, [org, ms[mi].id, addDays(today, off), type, desc, u.id]))[0].id;
    if ([2, 4, 5].includes(procs.indexOf(procs.find((x) => x[2] === type && x[1] === off)!))) {
      const rule = mi === 6 ? { d: 3, ct: "habiles", t: "Impugnación del fallo de tutela", b: "Decreto 2591 de 1991, art. 31" } :
        mi === 3 ? { d: 2, ct: "habiles", t: "Notificación surtida (mensaje de datos)", b: "Ley 2213 de 2022, art. 8" } : { d: 3, ct: "judiciales", t: "Recurso de reposición contra auto que niega cautelar", b: "CGP, art. 318" };
      const r = calculateTerm({ baseDate: addDays(today, off), duration: rule.d, unit: "dias", countType: rule.ct as any, startRule: "dia_siguiente", extendIfNonWorking: true, nonWorking: nw, jurisdiction: ms[mi].jur });
      const confirm = mi !== 3;
      await q(`INSERT INTO deadlines(organization_id, matter_id, proceeding_id, title, start_date, notified_on, duration, unit, count_type, computed_due_date, calc_trace, due_date, legal_basis, responsible_id, status, confirmed_by, confirmed_at, is_demo, created_by)
        VALUES ($1,$2,$3,$4,$5,$5,$6,'dias',$7,$8,$9,$10,$11,$12,$13,$14,$15,true,$16)`,
        [org, ms[mi].id, p, rule.t, addDays(today, off), rule.d, rule.ct, r.dueDate, { ...r, calculated_at: new Date().toISOString() }, confirm ? r.dueDate : null, rule.b, ms[mi].resp,
         confirm ? "confirmado" : "por_confirmar", confirm ? u.id : null, confirm ? new Date() : null, u.id]);
    }
  }
  // Un término vencido para mostrar el semáforo rojo
  await q(`INSERT INTO deadlines(organization_id, matter_id, title, start_date, duration, unit, count_type, computed_due_date, due_date, legal_basis, responsible_id, status, confirmed_by, confirmed_at, is_demo, created_by)
    VALUES ($1,$2,'Aportar pruebas documentales requeridas',$3,5,'dias','judiciales',$4,$4,'Requerimiento del despacho',$5,'confirmado',$5,now(),true,$5)`, [org, ms[7].id, addDays(today, -12), addDays(today, -2), u2.id]);

  const ev: [number | null, string, string, number, string, string][] = [
    [0, "Audiencia inicial (art. 372 CGP)", "audiencia", 4, "09:00", "Sala 4, Juzgado 12 Civil"], [2, "Audiencia de trámite y juzgamiento", "audiencia", 9, "14:30", "Virtual"],
    [5, "Reunión con el cliente — estrategia de la demanda", "compromiso", 2, "11:00", "Oficina"], [null, "Renovar póliza de responsabilidad profesional", "recordatorio", 15, "08:00", ""],
    [3, "Diligencia de inventarios y avalúos", "audiencia", 20, "10:00", "Juzgado 3 de Familia"],
  ];
  for (const [mi, t, cat, off, h, loc] of ev) await q(`INSERT INTO events(organization_id, title, category, starts_at, ends_at, matter_id, responsible_id, location, virtual_link, priority, is_demo, created_by)
    VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,'alta',true,$10)`, [org, t, cat, new Date(`${addDays(today, off)}T${h}:00-05:00`), new Date(new Date(`${addDays(today, off)}T${h}:00-05:00`).getTime() + 7200_000),
      mi === null ? null : ms[mi].id, mi === null ? u.id : ms[mi].resp, loc || null, loc === "Virtual" ? "https://example.test/sala-virtual" : null, u.id]);

  const tasks: [number | null, string, string, string, number | null, string][] = [
    [0, "Preparar audiencia inicial", u.id, "en_proceso", 3, "alta"], [0, "Solicitar dictamen pericial", u3.id, "pendiente", 7, "media"],
    [2, "Preparar interrogatorio de parte", u2.id, "pendiente", 8, "critica"], [5, "Elaborar demanda de nulidad", u.id, "en_revision", 10, "alta"],
    [6, "Presentar impugnación del fallo", u.id, "completada", -2, "critica"], [null, "Llamar a cliente Constructora Andina", u3.id, "pendiente", -1, "media"],
    [7, "Revisar liquidación del crédito", u2.id, "pendiente", -3, "alta"], [null, "Organizar archivo físico 2025", u3.id, "completada", -10, "baja"],
  ];
  for (const [mi, t, r, s, off, p] of tasks) await q(`INSERT INTO tasks(organization_id, title, responsible_id, status, due_date, priority, matter_id, case_id, completed_at, is_demo, created_by)
    VALUES ($1,$2,$3,$4,$5,$6,$7,(SELECT case_id FROM matters WHERE id=$7),$8,true,$9)`, [org, t, r, s, off === null ? null : addDays(today, off), p, mi === null ? null : ms[mi].id, s === "completada" ? new Date(Date.now() - 3 * 86400_000) : null, u.id]);

  // Finanzas
  const fees: [number, number, string, number][] = [[0, 0, "fijo", 18_000_000], [2, 1, "mixto", 12_000_000], [5, 3, "fijo", 30_000_000], [6, 4, "fijo", 2_500_000], [7, 1, "cuota_litis", 9_000_000]];
  for (const [mi, ci, ft, amt] of fees) {
    const f = (await q(`INSERT INTO fee_agreements(organization_id, client_id, case_id, matter_id, description, fee_type, agreed_amount, success_percent, agreed_on, is_demo, created_by)
      VALUES ($1,$2,(SELECT case_id FROM matters WHERE id=$3),$3,$4,$5,$6,$7,$8,true,$9) RETURNING id`, [org, cl[ci], ms[mi].id, `Honorarios ${matters[mi][4].toLowerCase()}`, ft, amt, ft === "fijo" ? null : 20, addDays(today, -180), u.id]))[0].id;
    const n = amt >= 10_000_000 ? 6 : 1;
    for (let i = 1; i <= n; i++) {
      const due = addMonths(addDays(today, -170), i - 1);
      const inst = (await q("INSERT INTO fee_installments(organization_id, agreement_id, number, due_date, amount) VALUES ($1,$2,$3,$4,$5) RETURNING id", [org, f, i, due, amt / n]))[0].id;
      if (due < addDays(today, -40) || (n === 1 && mi === 6)) await q(`INSERT INTO incomes(organization_id, kind, concept, amount, received_on, client_id, case_id, matter_id, agreement_id, installment_id, payment_method, is_demo, created_by)
        VALUES ($1,$2,$3,$4,$5,$6,(SELECT case_id FROM matters WHERE id=$7),$7,$8,$9,'transferencia',true,$10)`, [org, i === 1 ? "anticipo" : "pago_parcial", `Cuota ${i} honorarios`, amt / n, addDays(due, 2), cl[ci], ms[mi].id, f, inst, u.id]);
    }
  }
  const exps: [number | null, string, string, number, number][] = [
    [0, "notificaciones", "Envío de citación por correo certificado", 38_000, -100], [0, "peritajes", "Anticipo de honorarios del perito", 1_500_000, -60],
    [2, "transporte", "Viaje a Barranquilla para audiencia", 850_000, -55], [3, "certificaciones", "Registros civiles y certificados de tradición", 120_000, -30],
    [7, "gastos_judiciales", "Arancel judicial y copias", 210_000, -18], [null, "administrativos", "Suscripción software contable", 180_000, -15], [5, "copias", "Copias del expediente administrativo", 65_000, -5],
  ];
  for (const [mi, cat, con, amt, off] of exps) await q(`INSERT INTO expenses(organization_id, category, concept, amount, spent_on, matter_id, case_id, responsible_id, status, reimbursable, is_demo, created_by)
    VALUES ($1,$2,$3,$4,$5,$6,(SELECT case_id FROM matters WHERE id=$6),$7,'pagado',$8,true,$7)`, [org, cat, con, amt, addDays(today, off), mi === null ? null : ms[mi].id, u.id, mi !== null]);
  await q(`INSERT INTO invoices(organization_id, client_id, matter_id, concept, amount, issued_on, due_on, is_demo, created_by) VALUES ($1,$2,$3,'Gastos reembolsables del proceso',1538000,$4,$5,true,$6)`, [org, cl[0], ms[0].id, addDays(today, -45), addDays(today, -15), u.id]);

  // Documento de ejemplo (PDF generado, marcado como demostración)
  const buf = await pdf("Poder especial otorgado para representar al cliente en el proceso verbal de responsabilidad civil. (Texto de ejemplo.)");
  const key = `${org}/demo/${randomUUID()}.pdf`;
  const path = resolve(process.env.STORAGE_DIR ?? "storage", key);
  await mkdir(dirname(path), { recursive: true }); await writeFile(path, buf);
  const d = (await q(`INSERT INTO documents(organization_id, title, category, tags, client_id, case_id, matter_id, is_demo, created_by) VALUES ($1,'Poder especial (demo)','poder','{demo,poder}',$2,(SELECT case_id FROM matters WHERE id=$3),$3,true,$4) RETURNING id`, [org, cl[0], ms[0].id, u.id]))[0].id;
  await q(`INSERT INTO document_versions(organization_id, document_id, version, storage_key, original_name, mime_type, size_bytes, sha256, uploaded_by) VALUES ($1,$2,1,$3,'poder-especial-demo.pdf','application/pdf',$4,$5,$6)`,
    [org, d, key, buf.length, createHash("sha256").update(buf).digest("hex"), u.id]);

  await c.query("COMMIT");
  c.release();
  const shown = process.env.DEMO_PASSWORD ? "(la definida en DEMO_PASSWORD)" : PASS;
  console.log(`Organización DEMO creada.\n  Administrador: ${EMAIL} / ${shown}\n  Abogado:       andres.demo@lexcontrol.test / ${shown}\n  Asistente:     camila.demo@lexcontrol.test / ${shown}`);
  await pool.end();
}
main().catch(async (e) => { console.error(e); process.exit(1); });
