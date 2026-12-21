/**
 * Arranque del contenedor de LEXCONTROL.
 *
 * Si recibe ADMIN_DATABASE_URL (usuario administrador de PostgreSQL, como el que dan Railway o docker compose):
 *   1. Crea, si faltan, los roles lexcontrol_owner (migraciones), lexcontrol_app (aplicación, sujeto a RLS)
 *      y lexcontrol_backup (solo lectura para respaldos), y les fija la contraseña.
 *      Si no se dan OWNER_DB_PASSWORD / APP_DB_PASSWORD / BACKUP_DB_PASSWORD, genera contraseñas
 *      aleatorias en cada arranque: nadie necesita conocerlas porque la aplicación las recibe aquí.
 *   2. Crea la base (DB_NAME, por defecto lexcontrol) y las extensiones.
 *   3. Calcula DATABASE_URL y MIGRATION_DATABASE_URL con esos roles.
 * Sin ADMIN_DATABASE_URL usa DATABASE_URL y MIGRATION_DATABASE_URL tal como vengan.
 * Después aplica migraciones, carga la demo si SEED_DEMO=true y arranca Next.js.
 */
import { spawn, spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import pg from "pg";

const env = { ...process.env };
const log = (m) => console.log(`[lexcontrol] ${m}`);
const sslFor = (url) => (env.DATABASE_SSL === "true" || /sslmode=require/.test(url) ? { rejectUnauthorized: false } : undefined);

async function connect(url, tries = 30) {
  for (let i = 1; ; i++) {
    const c = new pg.Client({ connectionString: url, ssl: sslFor(url) });
    try { await c.connect(); return c; } catch (e) {
      await c.end().catch(() => {});
      if (i >= tries) throw e;
      log(`Esperando a PostgreSQL (${i}/${tries})…`);
      await new Promise((r) => setTimeout(r, 2000));
    }
  }
}

async function provision(adminUrl) {
  const db = env.DB_NAME || "lexcontrol";
  if (!/^[a-z_][a-z0-9_]*$/.test(db)) throw new Error("DB_NAME inválido");
  const pw = (k) => env[k] || randomBytes(24).toString("hex");
  const roles = [
    ["lexcontrol_owner", pw("OWNER_DB_PASSWORD"), "LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE"],
    ["lexcontrol_app", pw("APP_DB_PASSWORD"), "LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS"],
    ["lexcontrol_backup", pw("BACKUP_DB_PASSWORD"), "LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE BYPASSRLS"],
  ];
  const c = await connect(adminUrl);
  for (const [name, pass, attrs] of roles) {
    const exists = (await c.query("SELECT 1 FROM pg_roles WHERE rolname = $1", [name])).rowCount;
    try {
      await c.query(`${exists ? "ALTER" : "CREATE"} ROLE ${name} WITH ${attrs} PASSWORD ${c.escapeLiteral(pass)}`);
    } catch (e) {
      if (name !== "lexcontrol_backup") throw e;
      log(`Aviso: no se pudo preparar el rol de respaldo (${e.message}). Use las copias del proveedor.`);
    }
  }
  if (!(await c.query("SELECT 1 FROM pg_database WHERE datname = $1", [db])).rowCount) {
    await c.query(`CREATE DATABASE ${db} OWNER lexcontrol_owner`);
    log(`Base de datos ${db} creada.`);
  }
  await c.end();
  const inDb = new URL(adminUrl); inDb.pathname = `/${db}`;
  const c2 = await connect(inDb.toString());
  for (const ext of ["citext", "pgcrypto", "pg_trgm"]) await c2.query(`CREATE EXTENSION IF NOT EXISTS ${ext}`);
  await c2.query(`GRANT ALL ON SCHEMA public TO lexcontrol_owner`);
  await c2.end();
  const urlFor = (role, pass) => { const u = new URL(adminUrl); u.username = role; u.password = pass; u.pathname = `/${db}`; return u.toString(); };
  env.MIGRATION_DATABASE_URL = urlFor(roles[0][0], roles[0][1]);
  env.DATABASE_URL = urlFor(roles[1][0], roles[1][1]);
  env.BACKUP_DATABASE_URL = urlFor(roles[2][0], roles[2][1]);
  log("Roles y base de datos listos.");
}

function run(args, label) {
  log(label);
  const r = spawnSync("npx", args, { env, stdio: "inherit" });
  if (r.status !== 0) { log(`Falló: ${label}`); process.exit(r.status ?? 1); }
}

// Verifica que la carpeta de documentos sea escribible (en Railway, el volumen se monta como root).
{
  const dir = env.STORAGE_DIR || "storage";
  try {
    mkdirSync(dir, { recursive: true });
    const probe = join(dir, `.probe-${process.pid}`);
    writeFileSync(probe, "ok"); rmSync(probe);
  } catch (e) {
    log(`ERROR: no se puede escribir en ${dir} (${e.code}). Los documentos no podrán cargarse.`);
    log("En Railway defina la variable RAILWAY_RUN_UID=0; en otros servidores dé permisos al usuario 'node' (uid 1000).");
  }
}

if (env.ADMIN_DATABASE_URL) await provision(env.ADMIN_DATABASE_URL);
else if (!env.DATABASE_URL || !env.MIGRATION_DATABASE_URL) {
  console.error("Defina ADMIN_DATABASE_URL, o bien DATABASE_URL y MIGRATION_DATABASE_URL.");
  process.exit(1);
}
run(["tsx", "scripts/migrate.ts"], "Aplicando migraciones…");
if (env.SEED_DEMO === "true") run(["tsx", "--conditions=react-server", "scripts/seed-demo.ts"], "Verificando datos de demostración…");

const port = env.PORT || "3000";
log(`Iniciando LEXCONTROL en el puerto ${port}.`);
const app = spawn("npx", ["next", "start", "-p", port, "-H", "0.0.0.0"], { env, stdio: "inherit" });
for (const s of ["SIGTERM", "SIGINT"]) process.on(s, () => app.kill(s));
app.on("exit", (code) => process.exit(code ?? 0));
