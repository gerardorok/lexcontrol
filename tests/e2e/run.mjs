// Prueba de punta a punta de LEXCONTROL en un navegador real (Chromium + Playwright).
// Requiere el servidor en marcha (BASE, por defecto http://localhost:3100) y la base migrada.
// Crea una organización nueva en cada ejecución, de modo que no altera datos existentes.
import { createRequire } from "node:module";
import assert from "node:assert/strict";
const require = createRequire(import.meta.url);
let playwright;
try { playwright = require("playwright"); } catch { playwright = require("/opt/node22/lib/node_modules/playwright"); }
const { chromium, devices } = playwright;

const BASE = process.env.BASE ?? "http://localhost:3100";
const RUN = Date.now().toString(36);
const PASS = "Prueba2026segura";
const YEAR = new Intl.DateTimeFormat("en", { timeZone: "America/Bogota", year: "numeric" }).format(new Date());
const results = [];
const browser = await chromium.launch();
const errors = [];

function watch(page) {
  page.on("pageerror", (e) => errors.push(`[pageerror] ${page.url()} ${e.message}`));
  page.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource.*(404|403)/.test(m.text())) errors.push(`[console] ${page.url()} ${m.text().slice(0, 300)}`); });
}
async function step(name, fn) {
  const t = Date.now();
  try { await fn(); results.push(["✓", name, Date.now() - t]); console.log(`✓ ${name}`); }
  catch (e) { results.push(["✗", name, Date.now() - t]); await page.screenshot({ path: "test-results/fallo.png", fullPage: true }).catch(() => {}); console.log(`✗ ${name}\n   ${String(e.message ?? e).split("\n").slice(0, 6).join("\n   ")}`); throw e; }
}
/** Abre el modal cuyo botón contiene `trigger` y devuelve el <dialog> abierto. */
async function modal(page, trigger) {
  await page.getByRole("button", { name: trigger, exact: false }).first().click();
  const d = page.locator("dialog[open]");
  await d.waitFor();
  return d;
}
async function pick(scope, name, text) {
  const sel = scope.locator(`select[name=${name}]`);
  const value = await sel.locator("option").evaluateAll((os, t) => os.find((o) => o.textContent.includes(t))?.value, text);
  assert.ok(value !== undefined, `No hay opción "${text}" en ${name}`);
  await sel.selectOption(value);
}
async function register(page, who) {
  await page.goto(`${BASE}/registro`);
  await page.fill("[name=fullName]", who.name);
  await page.fill("[name=email]", who.email);
  await page.fill("[name=password]", PASS);
  await page.fill("[name=password2]", PASS);
  await page.fill("[name=orgName]", who.org);
  await page.fill("[name=city]", "Bogotá");
  await page.check("[name=accept]");
  await page.click("button[type=submit]");
  await page.waitForURL("**/dashboard");
}
async function login(page, email, password = PASS) {
  await page.goto(`${BASE}/login`);
  await page.fill("[name=email]", email);
  await page.fill("[name=password]", password);
  await page.click("button[type=submit]");
  await page.waitForURL("**/dashboard");
}
const text = (page) => page.locator("main").innerText();

const ctxA = await browser.newContext({ viewport: { width: 1366, height: 900 } });
const page = await ctxA.newPage();
watch(page);
const A = { name: "Laura Prueba", email: `laura.${RUN}@prueba.test`, org: `Despacho Prueba ${RUN}` };
let clientUrl, caseUrl, m1Url, m2Url, m1Code;

try {
  await step("Registro de usuario y organización", async () => {
    await register(page, A);
    assert.match(await page.locator("body").innerText(), new RegExp(A.org));
  });

  await step("Validación: el formulario de cliente rechaza campos vacíos", async () => {
    await page.goto(`${BASE}/clientes`);
    const d = await modal(page, "Nuevo cliente");
    await d.getByRole("button", { name: "Guardar cliente" }).click();
    await d.getByText(/obligatorio|requerido/i).first().waitFor();
    await d.getByLabel("Cerrar").click();
  });

  await step("Crear cliente (persona jurídica)", async () => {
    const d = await modal(page, "Nuevo cliente");
    await d.locator("select[name=person_type]").selectOption("juridica");
    await d.locator("[name=full_name]").fill(`Constructora Andina ${RUN} S.A.S.`);
    await d.locator("[name=id_number]").fill(`900${RUN.slice(-6).replace(/\D/g, "1")}`);
    await d.locator("[name=legal_rep_name]").fill("Mario Restrepo");
    await d.locator("[name=email]").fill("contacto@andina.test");
    await d.getByRole("button", { name: "Guardar cliente" }).click();
    await page.waitForURL(/\/clientes\/[0-9a-f-]{36}$/);
    clientUrl = page.url();
    assert.match(await text(page), /CLI-\d{4}/);
  });

  await step("Crear caso asociado al cliente", async () => {
    await page.goto(`${BASE}/casos`);
    const d = await modal(page, "Nuevo caso");
    await pick(d, "client_id", "Constructora Andina");
    await d.locator("[name=title]").fill("Incumplimiento contrato de obra");
    await d.locator("select[name=specialty]").selectOption({ index: 1 });
    await d.getByRole("button", { name: "Guardar caso" }).click();
    await page.waitForURL(/\/casos\/[0-9a-f-]{36}$/);
    caseUrl = page.url();
    assert.match(await text(page), new RegExp(`CAS-${YEAR}-\\d{3}`));
  });

  for (const [n, ref] of [[1, "Demanda verbal"], [2, "Tutela conexa"]]) {
    await step(`Crear expediente ${n} desde el caso (código EXP-${YEAR}-00${n})`, async () => {
      await page.goto(caseUrl);
      const d = await modal(page, "Nuevo expediente");
      await d.locator("select[name=specialty]").selectOption({ index: 1 });
      await d.locator("[name=authority]").fill("Juzgado 12 Civil del Circuito de Bogotá");
      await d.locator("[name=filing_number]").fill(`11001310301220260${n}100`);
      await d.locator("[name=plaintiff]").fill("Constructora Andina");
      await d.locator("[name=defendant]").fill(ref);
      await d.getByRole("button", { name: "Crear expediente" }).click();
      await page.waitForURL(/\/expedientes\/[0-9a-f-]{36}$/);
      const body = await text(page);
      assert.match(body, new RegExp(`EXP-${YEAR}-00${n}`), `Se esperaba EXP-${YEAR}-00${n}`);
      if (n === 1) { m1Url = page.url(); m1Code = `EXP-${YEAR}-001`; } else m2Url = page.url();
    });
  }

  await step("Cambiar estado procesal y verlo en el historial", async () => {
    await page.goto(`${m1Url}?tab=procesal`);
    const form = page.locator("form", { has: page.getByRole("button", { name: "Actualizar estado" }) });
    await form.locator("select[name=status_id]").selectOption({ index: 2 });
    const newStatus = (await form.locator("select[name=status_id] option:checked").innerText()).trim();
    await form.locator("[name=note]").fill("Admitida la demanda por auto");
    await form.getByRole("button", { name: "Actualizar estado" }).click();
    await page.getByText("Estado actualizado.").waitFor();
    await page.goto(`${m1Url}?tab=historial`);
    const body = await text(page);
    assert.ok(body.includes("Admitida la demanda por auto"), "La nota del cambio no aparece en el historial");
    assert.ok(body.includes(newStatus), "El nuevo estado no aparece en el historial");
  });

  await step("Registrar actuación (no genera términos automáticamente)", async () => {
    await page.goto(`${m1Url}?tab=actuaciones`);
    const d = await modal(page, "Actuación");
    await d.locator("[name=action_type]").fill("Auto admisorio");
    await d.locator("[name=description]").fill("Se admite la demanda y se ordena notificar al demandado.");
    await d.getByRole("button", { name: "Guardar actuación" }).click();
    await page.locator("dialog[open]").waitFor({ state: "detached" });
    await page.getByText("Se admite la demanda").first().waitFor();
    await page.goto(`${m1Url}?tab=agenda`);
    assert.ok(!(await text(page)).includes("Auto admisorio"), "Se creó un término automático al registrar la actuación");
  });

  await step("Calcular término (sugerido) y confirmarlo", async () => {
    await page.goto(m1Url);
    const d = await modal(page, "Término");
    await d.locator("[name=title]").fill("Contestación de la demanda");
    await d.locator("[name=base_date]").fill("2026-03-02");
    await d.locator("[name=duration]").fill("20");
    await d.locator("select[name=count_type]").selectOption("habiles");
    await d.getByRole("button", { name: "Calcular fecha sugerida" }).click();
    await d.getByText("Vencimiento sugerido").waitFor();
    // 20 días hábiles desde el 2 de marzo de 2026 (con festivos del 23 de marzo y Semana Santa).
    const suggested = await d.locator("input[name=due_date]").count();
    assert.equal(suggested, 0, "No debe haber fecha confirmada sin marcar la confirmación");
    await d.locator("[name=confirm]").check();
    const due = await d.locator("input[name=due_date]").inputValue();
    assert.match(due, /^2026-0[34]-\d{2}$/);
    await d.getByRole("button", { name: "Guardar término" }).click();
    await d.getByText("Debe declarar que verificó").waitFor(); // exige la casilla de verificación humana
    await d.locator("[name=verified]").check();
    await d.getByRole("button", { name: "Guardar término" }).click();
    await page.locator("dialog[open]").waitFor({ state: "detached" });
    await page.goto(`${m1Url}?tab=agenda`);
    const body = await text(page);
    assert.ok(body.includes("Contestación de la demanda"));
    assert.ok(/Confirmado/i.test(body), "El término debería figurar como confirmado");
  });

  await step("Guardar término por confirmar y confirmarlo después", async () => {
    await page.goto(m2Url);
    const d = await modal(page, "Término");
    await d.locator("[name=title]").fill("Impugnación del fallo de tutela");
    await d.locator("[name=base_date]").fill(new Date().toISOString().slice(0, 10));
    await d.locator("[name=duration]").fill("3");
    await d.locator("select[name=count_type]").selectOption("habiles");
    await d.getByRole("button", { name: "Calcular fecha sugerida" }).click();
    await d.getByText("Vencimiento sugerido").waitFor();
    await d.getByRole("button", { name: "Guardar término" }).click();
    await page.locator("dialog[open]").waitFor({ state: "detached" });
    await page.goto(`${BASE}/terminos`);
    const row = page.locator("tr", { hasText: "Impugnación del fallo de tutela" });
    assert.match(await row.innerText(), /por confirmar/i);
    await row.getByRole("button", { name: "Confirmar" }).click();
    const c = page.locator("dialog[open]");
    await c.getByRole("button", { name: "Confirmar vencimiento" }).click();
    await c.getByText("Debe declarar que verificó").waitFor();
    await c.locator("[name=verified]").check();
    await c.getByRole("button", { name: "Confirmar vencimiento" }).click();
    await c.waitFor({ state: "detached" });
    await page.waitForFunction(() => /Confirmado/i.test(document.querySelector("main")?.innerText ?? ""));
    await page.reload();
    const after = await page.locator("tr", { hasText: "Impugnación del fallo de tutela" }).innerText();
    assert.ok(/Confirmado/i.test(after) && !/por confirmar/i.test(after), after);
  });

  await step("Crear evento de agenda (audiencia)", async () => {
    await page.goto(m1Url);
    const d = await modal(page, "Evento");
    await d.locator("[name=title]").fill("Audiencia inicial art. 372 CGP");
    await d.locator("[name=date]").fill("2026-12-28");
    await d.locator("[name=start_time]").fill("09:00");
    await d.getByRole("button", { name: "Guardar evento" }).click();
    await page.locator("dialog[open]").waitFor({ state: "detached" });
    await page.goto(`${BASE}/agenda?view=mes&date=2026-12-28`);
    assert.ok((await text(page)).includes("Audiencia inicial"));
  });

  await step("Crear tarea y moverla en el tablero Kanban", async () => {
    await page.goto(m1Url);
    const d = await modal(page, "Tarea");
    await d.locator("[name=title]").fill(`Preparar interrogatorio ${RUN}`);
    await d.locator("[name=due_date]").fill("2026-12-24");
    await d.getByRole("button", { name: "Guardar tarea" }).click();
    await page.locator("dialog[open]").waitFor({ state: "detached" });
    await page.goto(`${BASE}/tareas?view=kanban`);
    const card = page.locator("[draggable=true]", { hasText: `Preparar interrogatorio ${RUN}` });
    await card.waitFor();
    await card.dragTo(page.locator("[data-status=en_proceso]"));
    await page.waitForTimeout(1500);
    await page.reload();
    const col = page.locator("[data-status=en_proceso]");
    assert.ok((await col.innerText()).includes(`Preparar interrogatorio ${RUN}`), "La tarea no quedó en la columna En proceso");
  });

  await step("Cargar documento PDF y abrir la vista previa privada", async () => {
    await page.goto(m1Url);
    const d = await modal(page, "Documento");
    const pdf = Buffer.from("%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj 2 0 obj<</Type/Pages/Kids[]/Count 0>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF");
    await d.locator("input[name=file]").setInputFiles({ name: "demanda.pdf", mimeType: "application/pdf", buffer: pdf });
    await d.locator("[name=title]").fill("Demanda radicada");
    await d.getByRole("button", { name: "Cargar documento" }).click();
    await page.locator("dialog[open]").waitFor({ state: "detached" });
    await page.goto(`${m1Url}?tab=documentos`);
    const link = page.locator("a[href^='/documentos/']", { hasText: "Demanda radicada" }).first();
    await link.click();
    await page.waitForURL(/\/documentos\/[0-9a-f-]{36}/);
    const id = page.url().split("/documentos/")[1].split("?")[0];
    const r = await page.request.get(`${BASE}/api/documentos/${id}`);
    assert.equal(r.status(), 200);
    assert.equal(r.headers()["content-type"], "application/pdf");
    const anon = await (await browser.newContext()).request.get(`${BASE}/api/documentos/${id}`, { maxRedirects: 0 });
    assert.ok([302, 303, 307, 401, 403, 404].includes(anon.status()), `Sin sesión el documento respondió ${anon.status()}`);
  });

  await step("Rechazar archivo con extensión falsa (no es un PDF real)", async () => {
    await page.goto(m1Url);
    const d = await modal(page, "Documento");
    await d.locator("input[name=file]").setInputFiles({ name: "malicioso.pdf", mimeType: "application/pdf", buffer: Buffer.from("MZ este es un ejecutable") });
    await d.locator("[name=title]").fill("Archivo falso");
    await d.getByRole("button", { name: "Cargar documento" }).click();
    await d.getByText(/no corresponde|no permitido|formato/i).first().waitFor();
    await d.getByLabel("Cerrar").click();
  });

  await step("Finanzas: honorarios, ingreso y gasto con saldos correctos", async () => {
    await page.goto(`${BASE}/finanzas`);
    let d = await modal(page, "Honorarios");
    await pick(d, "matter_id", m1Code);
    await d.locator("[name=description]").fill("Honorarios proceso verbal");
    await d.locator("[name=agreed_amount]").fill("3.000.000");
    await d.getByRole("button", { name: "Registrar honorarios" }).click();
    await page.locator("dialog[open]").waitFor({ state: "detached" });

    d = await modal(page, "Ingreso");
    await d.locator("[name=concept]").fill("Anticipo de honorarios");
    await d.locator("[name=amount]").fill("1.000.000");
    await pick(d, "matter_id", m1Code);
    await pick(d, "agreement_id", "Honorarios proceso verbal");
    await d.getByRole("button", { name: "Registrar ingreso" }).click();
    await page.locator("dialog[open]").waitFor({ state: "detached" });

    d = await modal(page, "Gasto");
    await d.locator("select[name=status]").selectOption("pagado");
    await d.locator("[name=concept]").fill("Arancel judicial");
    await d.locator("[name=amount]").fill("200000");
    await pick(d, "matter_id", m1Code);
    await d.getByRole("button", { name: "Registrar gasto" }).click();
    await page.locator("dialog[open]").waitFor({ state: "detached" });

    await page.goto(`${m1Url}?tab=finanzas`);
    const body = (await text(page)).replace(/\u00a0/g, " ");
    const val = (label) => { const m = body.match(new RegExp(`${label}\\s*\\n\\s*\\$\\s*([\\d.]+)`)); return m && Number(m[1].replace(/\./g, "")); };
    assert.equal(val("Honorarios pactados"), 3000000);
    assert.equal(val("Honorarios recaudados"), 1000000);
    assert.equal(val("Saldo pendiente de cobro"), 2000000);
    assert.equal(val("Gastos pagados"), 200000);
    assert.equal(val("Resultado neto de caja"), 800000);
  });

  await step("Panel principal con indicadores enlazados", async () => {
    await page.goto(`${BASE}/dashboard`);
    const body = await text(page);
    assert.ok(/Expedientes activos/i.test(body));
    assert.ok(await page.locator("main a[href^='/expedientes']").count() > 0);
  });

  await step("Búsqueda global encuentra el expediente por código", async () => {
    await page.goto(`${BASE}/buscar?q=${m1Code}`);
    assert.ok((await text(page)).includes(m1Code));
  });

  await step("Informes: exportación PDF y Excel", async () => {
    for (const [f, ct] of [["pdf", "application/pdf"], ["xlsx", "spreadsheetml"]]) {
      const r = await page.request.get(`${BASE}/api/informes?type=ingresos&format=${f}`);
      assert.equal(r.status(), 200);
      assert.ok(r.headers()["content-type"].includes(ct));
      assert.ok((await r.body()).length > 1000);
    }
  });

  await step("Auditoría registra las operaciones", async () => {
    await page.goto(`${BASE}/auditoria`);
    const body = await text(page);
    assert.ok(/expediente|matters/i.test(body) && /Creación|insert/i.test(body));
  });

  await step("Persistencia: cerrar sesión y volver a entrar", async () => {
    await page.getByRole("button", { name: "Perfil" }).click();
    await page.getByRole("button", { name: "Cerrar sesión" }).click();
    await page.waitForURL("**/login");
    await page.goto(m1Url);
    await page.waitForURL("**/login**");
    await login(page, A.email);
    await page.goto(m1Url);
    assert.ok((await text(page)).includes(m1Code));
  });

  await step("Aislamiento: otra organización no ve los datos de la primera", async () => {
    const ctxB = await browser.newContext();
    const pb = await ctxB.newPage();
    watch(pb);
    await register(pb, { name: "Pedro Ajeno", email: `pedro.${RUN}@prueba.test`, org: `Firma Ajena ${RUN}` });
    for (const url of [m1Url, clientUrl, caseUrl]) {
      const r = await pb.goto(url);
      const body = await pb.locator("body").innerText();
      assert.ok(r.status() === 404 || /no encontr|no existe/i.test(body), `La URL ${url} fue accesible desde otra organización`);
      assert.ok(!body.includes("Constructora Andina"));
    }
    await pb.goto(`${BASE}/buscar?q=Andina`);
    assert.ok(!(await pb.locator("main").innerText()).includes("Constructora Andina"));
    await pb.goto(`${BASE}/expedientes`);
    assert.ok(!(await pb.locator("main").innerText()).includes(m1Code));
    await ctxB.close();
  });

  await step("Permisos: el rol asistente no accede a finanzas ni configuración", async () => {
    const ctxC = await browser.newContext();
    const pc = await ctxC.newPage();
    await login(pc, "camila.demo@lexcontrol.test", process.env.DEMO_PASSWORD ?? "Demo2026lex");
    for (const p of ["/finanzas", "/configuracion", "/auditoria"]) {
      await pc.goto(BASE + p);
      assert.ok(pc.url().includes("/sin-permiso"), `${p} no redirigió a /sin-permiso (url ${pc.url()})`);
    }
    await pc.goto(`${BASE}/dashboard`);
    const nav = await pc.locator("nav").first().innerText();
    assert.ok(!nav.includes("Finanzas"), "El menú muestra Finanzas a un rol sin permiso");
    const r = await pc.request.get(`${BASE}/api/informes?type=ingresos&format=pdf`, { maxRedirects: 0 });
    assert.ok(r.status() !== 200, "El asistente pudo exportar un informe financiero");
    await ctxC.close();
  });

  await step("Vista móvil sin desbordamiento horizontal", async () => {
    const ctxM = await browser.newContext({ ...devices["iPhone 13"] });
    const pm = await ctxM.newPage();
    await login(pm, A.email);
    for (const p of ["/dashboard", "/expedientes", m1Url.replace(BASE, ""), "/tareas?view=kanban", "/finanzas", "/agenda"]) {
      await pm.goto(BASE + p);
      const over = await pm.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      assert.ok(over <= 1, `${p} desborda ${over}px en móvil`);
    }
    await pm.goto(`${BASE}/dashboard`);
    await pm.screenshot({ path: process.env.SHOT_DIR ? `${process.env.SHOT_DIR}/movil-dashboard.png` : "test-results/movil-dashboard.png" });
    await ctxM.close();
  });
} catch {
  process.exitCode = 1;
} finally {
  await browser.close();
  const ok = results.filter((r) => r[0] === "✓").length;
  console.log(`\n${ok}/${results.length} pasos correctos.`);
  if (errors.length) { console.log(`Errores del navegador:\n${[...new Set(errors)].join("\n")}`); process.exitCode = 1; }
}
