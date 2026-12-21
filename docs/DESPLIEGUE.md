# Despliegue, respaldos y recuperación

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
