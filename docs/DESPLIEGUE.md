# Despliegue, respaldos y recuperación

## 0. Acceso permanente en internet con Railway (recomendado para probar)

El repositorio trae un `Dockerfile` que, al arrancar, crea los roles y la base de datos, aplica las migraciones, carga la demo (si se pide) e inicia la aplicación. No hay que ejecutar comandos.

Las pantallas de Railway cambian con el tiempo: los nombres de los botones pueden variar un poco.

1. Entre a <https://railway.com> e inicie sesión con su cuenta de GitHub.
2. **New Project → Deploy from GitHub repo** y elija `gerardorok/lexcontrol`. Railway detecta el `Dockerfile` y empieza a construir. Es normal que este primer intento falle: todavía no tiene base de datos.
3. En el mismo proyecto: **Create → Database → PostgreSQL**.
4. Abra el servicio **lexcontrol → Variables** y agregue:

   | Variable | Valor |
   |---|---|
   | `ADMIN_DATABASE_URL` | `${{Postgres.DATABASE_URL}}` (Railway la completa sola) |
   | `SEED_DEMO` | `true` (o `false` si no quiere datos de demostración) |
   | `DEMO_PASSWORD` | una contraseña propia para los usuarios demo; **no** use la del README, porque el repositorio es público |
   | `RAILWAY_RUN_UID` | `0` (permite escribir en el volumen de documentos) |

5. En el servicio **lexcontrol**, agregue un **Volume** con ruta de montaje `/data`. Ahí se guardan los documentos; sin volumen se perderían en cada despliegue.
6. **Settings → Networking → Generate Domain**. Railway le da una dirección `https://….up.railway.app`, que es su acceso permanente, también desde el celular.
7. Espere a que el despliegue quede en verde y entre con `demo@lexcontrol.test` y la contraseña que definió en `DEMO_PASSWORD`, o cree su propia firma en `/registro`.

Después de configurarlo así, cada `git push` a `main` vuelve a desplegar la aplicación automáticamente. Los datos y los documentos se conservan.

**Costo:** Railway ofrece un crédito de prueba y luego cobra por uso (el plan básico cuesta alrededor de 5 USD al mes). Verifique los precios vigentes en su sitio.

**Seguridad:** con la dirección pública, cualquiera puede abrir la página de inicio de sesión y registrarse como una firma nueva. Cada firma queda aislada de las demás, pero no cargue datos reales de clientes hasta revisar `docs/SEGURIDAD.md`.

## 0.1 En su computador con Docker

Con Docker Desktop instalado:

```bash
git clone https://github.com/gerardorok/lexcontrol
cd lexcontrol
docker compose up --build
```

Abra <http://localhost:3000> y entre con `demo@lexcontrol.test` / `Demo2026lex`. Los datos persisten entre reinicios (volúmenes `pgdata` y `files`). Para detenerla: `docker compose down`; los datos se conservan.

## 1. Producción

1. Prepare PostgreSQL 16 o superior (por ejemplo Amazon RDS, Google Cloud SQL, Azure, Supabase o un servidor propio) y cree **tres roles**:
   - `lexcontrol_owner`: dueño del esquema; solo para migraciones.
   - `lexcontrol_app`: `NOSUPERUSER NOBYPASSRLS`; usado por la aplicación.
   - `lexcontrol_backup`: `BYPASSRLS`, solo lectura; para `pg_dump`. Algunos proveedores administrados no permiten `BYPASSRLS`; en ese caso use las instantáneas del proveedor (ver sección 3).

   `scripts/setup-local-db.sh` muestra las sentencias exactas. Instale las extensiones `citext`, `pgcrypto` y `pg_trgm`.
2. Configure las variables de entorno (vea `.env.example`):
   - `DATABASE_URL`: rol `lexcontrol_app`.
   - `MIGRATION_DATABASE_URL`: rol `lexcontrol_owner`.
   - `BACKUP_DATABASE_URL`: rol `lexcontrol_backup`.
   - `STORAGE_DIR`: carpeta privada y persistente, fuera del código.
   - `SESSION_DAYS` y `SESSION_IDLE_HOURS`.
3. Instale, migre y compile:

   ```bash
   npm ci
   npm run db:migrate
   npm run build
   ```
4. Ejecute `npm start` detrás de un proxy con **HTTPS** (Nginx, Caddy o el balanceador del proveedor). La cookie de sesión exige HTTPS en producción.
5. Haga persistente `STORAGE_DIR`, en un volumen con respaldo. Para servidores sin disco persistente (contenedores efímeros o serverless), implemente `StorageProvider` sobre S3 u otro servicio equivalente con URL firmadas. Vea `docs/ARQUITECTURA.md` §7.
6. **No** ejecute `npm run db:demo` en producción.

Plataformas: cualquier servidor Node 22 (VM, Docker, Railway, Render o Fly.io). En Vercel se necesita almacenamiento externo para los documentos, porque su disco es efímero.

## 2. Respaldo

```bash
npm run db:backup                  # destino ./backups
bash scripts/backup.sh /ruta/segura
```

- Genera `db.dump` (`pg_dump` en formato personalizado), `storage.tar.gz` con los documentos y `SHA256SUMS`.
- Los archivos se crean con permisos `0600` y la carpeta `0700`. Contienen datos personales: guárdelos cifrados y fuera del servidor.
- Retención: conserva los últimos 14 respaldos (variable `KEEP`). Si el proceso falla, no deja respaldos incompletos.
- Programación sugerida (cron, todos los días a las 2:15 a. m.):

  ```
  15 2 * * * cd /srv/lexcontrol && bash scripts/backup.sh /srv/backups >> /var/log/lexcontrol-backup.log 2>&1
  ```
- Copie la carpeta a un almacenamiento externo (S3 con cifrado y bloqueo de objetos, por ejemplo). Regla 3-2-1: tres copias, dos medios, una fuera del sitio.

## 3. Restauración

```bash
bash scripts/restore.sh backups/lexcontrol-AAAAMMDDTHHMMSSZ
```

1. Verifica las sumas SHA-256.
2. Pide escribir `RESTAURAR` como confirmación.
3. Ejecuta `pg_restore --clean` con el rol propietario.
4. Restaura los documentos en `STORAGE_DIR`.

**Recomendación:** pruebe la restauración cada mes en una base separada. Así se verificó este procedimiento: se restauró en una base nueva y los conteos de expedientes, auditoría y documentos coincidieron con el origen, con la RLS forzada conservada.

Si usa un proveedor administrado, active además la recuperación a un punto en el tiempo (PITR). Con ella el punto de recuperación queda en minutos en lugar de un día.

## 4. Verificación después de desplegar

```bash
BASE=https://su-dominio npm run test:e2e   # crea una organización de prueba; hágalo en un entorno de pruebas, no en producción
npm test                                   # requiere acceso a una base de pruebas
```

## 5. Año nuevo

Al registrarse, cada organización recibe los festivos y la vacancia judicial del año anterior hasta dos años adelante. Para años posteriores, use **Configuración → Calendario → Generar año**. El calculador advierte cuando un término cae en un año sin calendario cargado. Las suspensiones de términos que decrete el Consejo Superior de la Judicatura deben registrarse manualmente en ese mismo calendario.
