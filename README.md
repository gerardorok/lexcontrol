# LEXCONTROL

Plataforma de gestión jurídica para abogados litigantes y firmas en Colombia: clientes, casos, expedientes, actuaciones, términos procesales, agenda, tareas, documentos, finanzas, informes y auditoría. Multiempresa, con aislamiento de datos en la base (RLS de PostgreSQL).

> La aplicación **sugiere** fechas de vencimiento de términos; **nunca las da por definitivas**. Un abogado debe revisar la norma aplicable y confirmarlas.

## Probarla

- **En internet, con acceso permanente:** despliegue en Railway en unos minutos, sin comandos. Siga [`docs/DESPLIEGUE.md` §0](docs/DESPLIEGUE.md#0-acceso-permanente-en-internet-con-railway-recomendado-para-probar).
- **En su computador, con Docker:** `docker compose up --build` y abra http://localhost:3000.

## Requisitos (desarrollo sin Docker)

- Node.js 22 o superior
- PostgreSQL 16 o superior (con las extensiones `citext`, `pgcrypto` y `pg_trgm`)

## Puesta en marcha local

```bash
npm install
cp .env.example .env.local          # ajuste las contraseñas
sudo npm run db:setup               # crea roles (owner, app, backup) y la base; requiere acceso al usuario postgres
npm run db:migrate                  # aplica db/migrations/*.sql
npm run db:demo                     # OPCIONAL: organización de demostración (claramente marcada como DEMO)
npm run dev                         # http://localhost:3000
```

Cree su cuenta en `/registro`. Cada registro crea una organización nueva con 6 roles, 12 estados procesales, reglas de términos (marcadas «requieren revisión») y el calendario de festivos y vacancia judicial de 4 años.

Usuarios de demostración (solo si ejecutó `db:demo`; contraseña `Demo2026lex`):

| Correo | Rol |
|---|---|
| demo@lexcontrol.test | Administrador |
| andres.demo@lexcontrol.test | Abogado |
| camila.demo@lexcontrol.test | Asistente jurídico (sin acceso a finanzas) |

## Scripts

| Script | Qué hace |
|---|---|
| `npm run dev` / `build` / `start` | Desarrollo, compilación y servidor de producción |
| `npm run lint` | Verificación de tipos de TypeScript |
| `npm test` | Pruebas unitarias (motor de términos, validación) y de base de datos (RLS, códigos, auditoría) |
| `npm run test:e2e` | Flujo completo en navegador (Playwright) contra `BASE` (por defecto `http://localhost:3100`) |
| `npm run test:crawl` | Recorre todas las páginas como usuario demo y reporta errores |
| `npm run db:migrate` | Aplica migraciones pendientes |
| `npm run db:backup` / `db:restore` | Respaldo y restauración (ver `docs/DESPLIEGUE.md`) |

## Documentación

- [`docs/ARQUITECTURA.md`](docs/ARQUITECTURA.md): arquitectura, carpetas, modelo de datos, motor de términos, preparación para IA y OCR
- [`docs/SEGURIDAD.md`](docs/SEGURIDAD.md): multiempresa, permisos, auditoría, Ley 1581 de 2012
- [`docs/DESPLIEGUE.md`](docs/DESPLIEGUE.md): producción, respaldos, recuperación
- [`docs/ESTADO.md`](docs/ESTADO.md): qué está implementado y probado, limitaciones conocidas y siguientes pasos
