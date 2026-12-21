// Recorre todas las páginas autenticadas y reporta errores HTTP, de consola y de servidor.
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
let pw; try { pw = require("playwright"); } catch { pw = require("/opt/node22/lib/node_modules/playwright"); }
const { chromium } = pw;
const BASE = process.env.BASE ?? "http://localhost:3100";
const browser = await chromium.launch();
const page = await browser.newPage();
const errors = [];
page.on("console", (m) => { if (m.type() === "error") errors.push(`[console] ${page.url()} ${m.text().slice(0, 200)}`); });
page.on("pageerror", (e) => errors.push(`[pageerror] ${page.url()} ${e.message.slice(0, 200)}`));
await page.goto(`${BASE}/login`);
await page.fill("input[name=email]", process.env.EMAIL ?? "demo@lexcontrol.test");
await page.fill("input[name=password]", process.env.DEMO_PASSWORD ?? "Demo2026lex");
await page.click("button[type=submit]");
await page.waitForURL("**/dashboard", { timeout: 30000 });
const paths = ["/dashboard", "/clientes", "/casos", "/expedientes", "/agenda", "/agenda?view=semana", "/agenda?view=dia", "/terminos", "/tareas", "/tareas?view=kanban", "/tareas?view=calendario", "/tareas?view=equipo", "/tareas?view=vencidas",
  "/documentos", "/finanzas", "/finanzas?tab=honorarios", "/finanzas?tab=ingresos", "/finanzas?tab=gastos", "/finanzas?tab=cobro", "/finanzas?tab=rentabilidad", "/informes",
  ...["expedientes_activos","expedientes_terminados","expedientes_especialidad","expedientes_estado","audiencias","terminos","tareas_pendientes","tareas_completadas","ingresos","gastos","cartera","rentabilidad"].map((t) => `/informes?type=${t}`),
  ...["organizacion","usuarios","roles","estados","reglas","calendario","alertas"].map((t) => `/configuracion?tab=${t}`), "/auditoria", "/buscar?q=EXP", "/perfil"];
const detail = async (listPath, sel) => {
  await page.goto(BASE + listPath);
  const href = await page.locator(sel).first().getAttribute("href").catch(() => null);
  return href ? [href.split("?")[0]] : [];
};
for (const [l, s] of [["/clientes", "a[href^='/clientes/']"], ["/casos", "a[href^='/casos/']"], ["/expedientes", "a[href^='/expedientes/']"], ["/tareas?view=lista", "a[href^='/tareas/']"], ["/documentos", "a[href^='/documentos/']"], ["/agenda?view=mes", "a[href^='/agenda/']"]])
  paths.push(...(await detail(l, s)));
const matter = paths.find((p) => /^\/expedientes\/[0-9a-f-]{36}$/.test(p));
for (const t of ["procesal", "actuaciones", "agenda", "tareas", "documentos", "finanzas", "historial"]) paths.push(`${matter}?tab=${t}`);
const client = paths.find((p) => /^\/clientes\/[0-9a-f-]{36}$/.test(p));
for (const t of ["casos", "expedientes", "documentos", "finanzas", "historial"]) paths.push(`${client}?tab=${t}`);
for (const p of paths) {
  const r = await page.goto(BASE + p);
  const status = r?.status();
  const text = await page.locator("body").innerText();
  const bad = status !== 200 || /Ocurrió un error|Application error|Unhandled Runtime Error/.test(text);
  console.log(`${bad ? "✗" : "✓"} ${status} ${p}`);
}
for (const f of ["pdf", "xlsx"]) {
  const r = await page.request.get(`${BASE}/api/informes?type=cartera&format=${f}`);
  console.log(`${r.status() === 200 ? "✓" : "✗"} export ${f} ${r.status()} ${r.headers()["content-type"]} ${(await r.body()).length} bytes`);
}
const ics = await page.request.get(`${BASE}/api/agenda/ics`);
console.log(`${ics.status() === 200 ? "✓" : "✗"} ics ${(await ics.text()).split("BEGIN:VEVENT").length - 1} eventos`);
console.log(errors.length ? `\nERRORES:\n${[...new Set(errors)].join("\n")}` : "\nSin errores de consola.");
await browser.close();
