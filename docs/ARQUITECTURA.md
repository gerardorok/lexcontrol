# Arquitectura de LEXCONTROL

## 1. Decisiones principales

| Decisión | Elección | Motivo |
|---|---|---|
| Aplicación | Next.js 16 (App Router) + React 19 + TypeScript | Un solo proyecto para la interfaz y el servidor; Server Components y Server Actions evitan una API REST paralela que habría que proteger dos veces |
| Base de datos | PostgreSQL 16, SQL plano con `pg` | Necesitamos funciones propias del motor: RLS, disparadores, llaves foráneas compuestas, bloqueos por fila. Un ORM las esconde |
| Aislamiento multiempresa | Columna `organization_id` + **Row Level Security forzada** | El aislamiento no depende de que cada consulta recuerde filtrar: la base rechaza lo que no sea de la organización activa |
| Validación | zod 4 en cada Server Action | Mensajes en español por campo; todo dato de entrada se valida en el servidor |
| Estilos | Tailwind CSS 4 | Paleta azul marino, gris y blanco definida en `src/app/globals.css` |
| Gráficas | Recharts | Paleta categórica validada para daltonismo; ejes únicos; tabla equivalente |
| Exportaciones | exceljs (Excel), pdfkit (PDF) | Generadas en el servidor y descargadas por una ruta autenticada |
| Archivos | Interfaz `StorageProvider`; implementación local privada | Se puede cambiar por S3, Supabase Storage o GCS sin tocar módulos |

## 2. Estructura de carpetas

```
db/migrations/           SQL versionado (001 núcleo, 002 jurídico, 003 documentos y finanzas, 004 seguridad, 005 rol de respaldo)
scripts/                 migrate.ts, seed-demo.ts, setup-local-db.sh, backup.sh, restore.sh
src/
  app/
    (auth)/              login, registro
    (app)/               módulos autenticados (layout con menú lateral y barra superior)
      dashboard, clientes, casos, expedientes, agenda, terminos, tareas,
      documentos, finanzas, informes, configuracion, auditoria, buscar, perfil
    api/
      documentos/[id]    descarga y vista previa autenticada de documentos y versiones
      informes           exportación PDF y Excel
      agenda/ics         exportación iCalendar de la agenda
    onboarding, cambiar-clave, sin-permiso
  actions/               Server Actions (escrituras): validación, permisos y transacción
  server/                consultas de lectura y lógica de dominio (finanzas, alertas, informes, términos)
  lib/
    db.ts                pool y withTenant() (contexto de organización y usuario por transacción)
    context.ts           requireContext() para páginas, actionContext() para acciones
    auth/                contraseñas (scrypt) y sesiones
    terms/               motor de cálculo de términos (puro, probado)
    storage/             almacenamiento de archivos
    permissions.ts, constants.ts, validation.ts, format.ts
  components/            ui (tablas, modales, formularios, filtros), layout, formularios por módulo, gráficas
tests/
  unit/                  motor de términos y validación
  db/                    RLS, códigos consecutivos, inmutabilidad, auditoría, permisos SQL
  e2e/                   run.mjs (flujo completo), crawl.mjs (todas las páginas)
docs/
```

## 3. Flujo de una petición

1. `requireContext(permiso?)` (páginas) o `actionContext(...permisos)` (acciones) lee la cookie `lx_session`, valida la sesión y la membresía activa, y carga los permisos del rol, con los permisos añadidos o retirados por usuario.
2. Toda consulta pasa por `ctx.db(tx => …)`, que abre una transacción y fija `app.org_id`, `app.user_id`, `app.scope_all` e `app.ip` con `set_config(..., true)`.
3. PostgreSQL aplica las políticas RLS. Las escrituras disparan la auditoría con el usuario y la IP del contexto.
4. Las acciones devuelven `ActionResult` (errores por campo o mensaje general). Los formularios conservan lo escrito si hay error.

## 4. Modelo de datos

Jerarquía principal: **Organización → Cliente → Caso → Expediente → (actuaciones, términos, eventos, tareas, documentos, movimientos financieros)**.

| Tabla | Propósito |
|---|---|
| `organizations`, `users`, `memberships`, `roles` | Multiempresa: un usuario puede pertenecer a varias organizaciones con un rol en cada una |
| `sessions`, `login_attempts` | Sesiones (token guardado como hash) y control de intentos fallidos |
| `clients` | Persona natural o jurídica (código `CLI-0001`) |
| `cases` | Asunto del cliente (`CAS-AAAA-001`) |
| `matters` | Expediente (`EXP-AAAA-001`), con radicado, despacho, partes, cuantía y estado procesal |
| `matter_statuses`, `matter_status_history` | Estados configurables por organización e historial con el nombre del estado congelado al momento del cambio |
| `matter_assignees` | Equipo del expediente (define la visibilidad para quien no tiene `matters.view_all`) |
| `proceedings` | Actuaciones procesales (cronología) |
| `term_rules`, `non_working_days`, `deadlines` | Reglas de términos, calendario no hábil y términos (fecha sugerida, fecha confirmada y trazabilidad) |
| `events`, `tasks` | Agenda (audiencias, vencimientos, compromisos, recordatorios) y tareas (`TAR-AAAA-0001`) |
| `documents`, `document_versions` | Metadatos, etiquetas, hash, versiones, más `extracted_text`/`extraction_meta` reservados para OCR |
| `fee_agreements`, `fee_installments` | Honorarios pactados y plan de cuotas |
| `invoices` | Cuentas de cobro (`CC-AAAA-001`, con número externo opcional de factura electrónica) |
| `incomes`, `expenses` | Dinero efectivamente recibido y gastos (pendiente, pagado, reembolsable) |
| `notifications` | Notificaciones internas por usuario |
| `audit_logs` | Bitácora inmutable (solo inserción por disparador) |
| `counters` | Consecutivos por organización, prefijo y año |

### Códigos consecutivos

- Los asigna el disparador `assign_code()` con `next_counter()`, un `INSERT … ON CONFLICT DO UPDATE` que bloquea la fila del contador. Dos usuarios simultáneos no pueden obtener el mismo número (probado con 40 inserciones concurrentes).
- El año es el de Bogotá y la numeración se reinicia cada año.
- El valor enviado por el cliente se ignora.
- El disparador `forbid_code_change()` impide modificar un código. Un registro anulado conserva su número, que no se reutiliza.

### Finanzas: pactado frente a recaudado

- **Honorarios pactados:** `fee_agreements.agreed_amount`. No es dinero recibido.
- **Recaudado:** suma de `incomes` de tipo honorario (excluye reembolsos de gastos).
- **Saldo pendiente:** pactado − recaudado.
- **Resultado neto de caja:** ingresos recibidos − gastos pagados.

## 5. Motor de términos (`src/lib/terms/`)

- Tipos de conteo:
  - **Días hábiles:** excluye fines de semana, festivos y suspensiones.
  - **Días calendario:** solo las suspensiones interrumpen el conteo.
  - **Días judiciales:** además excluye vacancia judicial y cierres de despacho.
- Unidades: días, meses y años. Inicio del cómputo: día siguiente o mismo día. Opción para trasladar al siguiente día hábil.
- Festivos de Colombia calculados según la Ley 51 de 1983 (traslado al lunes y fechas que dependen de la Pascua). Vacancia judicial de Semana Santa y del 20 de diciembre al 10 de enero.
- Cada cálculo guarda su **trazabilidad**: entrada, explicación, días excluidos con su motivo y advertencias. Ejemplo de advertencia: un término en días hábiles que atraviesa la vacancia judicial.
- **Flujo obligatorio:** el cálculo produce `computed_due_date` (sugerida). `due_date` solo se llena cuando una persona confirma y declara haber verificado la norma. Una restricción `CHECK` impide el estado `confirmado` sin fecha ni responsable de la confirmación.
- Registrar una actuación **no** crea términos. El usuario puede generar uno desde la actuación, revisando el cálculo.
- Las reglas precargadas (CGP, CPACA, tutela, Ley 2213) quedan marcadas «requiere revisión» y son editables por organización.

## 6. Preparación para IA y OCR (no implementado)

- `documents.extracted_text` y `extraction_meta` (motor, idioma, confianza, fecha) están listos para que un proceso en segundo plano guarde el texto extraído.
- La búsqueda usa `pg_trgm`. El texto extraído podrá indexarse con un índice de texto completo (`tsvector` en español).
- Reglas para una futura integración de IA:
  - Solo lee documentos de la organización activa, a través del mismo `withTenant`, sin acceso que salte la RLS.
  - Cita el documento o la norma de donde sale cada afirmación.
  - Nunca escribe `due_date` ni confirma términos; solo puede proponer `computed_due_date` con trazabilidad.
  - Se registra en `audit_logs`.

## 7. Integraciones futuras

- **Google Calendar y Outlook:** hoy existe la exportación `.ics` (`/api/agenda/ics`), que se puede importar o suscribir manualmente. La sincronización bidireccional requiere OAuth con cada proveedor, guardar tokens cifrados por usuario y un proceso de sincronización. No está implementada.
- **Notificaciones por correo o WhatsApp:** hoy las alertas son internas (campana y panel). Para enviarlas fuera de la aplicación se necesita un proveedor de correo y una tarea programada que recorra los umbrales de `term_alert_offsets`.
- **Almacenamiento en la nube:** implementar `StorageProvider` para S3 o Supabase con URL firmadas de corta duración, sin enlaces públicos.
