# Seguridad y protección de datos

## 1. Aislamiento entre organizaciones

- Todas las tablas de negocio tienen `organization_id` y **RLS con `FORCE ROW LEVEL SECURITY`**. La política `tenant_isolation` solo deja ver y escribir filas cuya organización coincide con `app.org_id`, que la aplicación fija en cada transacción.
- La aplicación se conecta con `lexcontrol_app`: no es superusuario, no tiene `BYPASSRLS` ni es dueño de las tablas, así que no puede saltarse las políticas.
- Las llaves foráneas son **compuestas** (`organization_id, id`): un expediente no puede apuntar a un caso de otra organización aunque se conozca su UUID. Lo mismo vale para el responsable, que debe ser miembro de la organización.
- Sin contexto de organización, las consultas no devuelven nada.
- Pruebas automáticas (`tests/db/security.test.ts` y el paso «Aislamiento» de `tests/e2e/run.mjs`):
  - Lectura, actualización e inserción cruzadas: rechazadas.
  - URLs de otra organización: responden 404.
  - La búsqueda global no muestra datos de otra organización.

## 2. Visibilidad dentro de la organización

- Con `matters.view_all` se ven todos los expedientes. Sin ese permiso, solo los expedientes de los que el usuario es responsable o en los que fue asignado al equipo (funciones SQL `app_can_see_matter` y `app_can_see_case`). La regla se aplica en la base.
- Las finanzas exigen `finance.view`, y los informes financieros también la piden en la ruta de exportación.

## 3. Roles y permisos

Roles predeterminados: Administrador, Socio/Director, Abogado, Abogado auxiliar, Asistente jurídico y Auxiliar administrativo (este último orientado a facturación y cartera: consulta expedientes, pero no los modifica). Se pueden editar por organización y ajustar por usuario (permisos añadidos o retirados).

| Permiso | Uso |
|---|---|
| `org.manage` | Configuración, usuarios y roles |
| `audit.view` | Bitácora de auditoría |
| `clients.view` / `clients.manage` | Clientes |
| `matters.view_all` / `matters.manage` | Expedientes y casos |
| `proceedings.manage` | Actuaciones y términos |
| `agenda.manage`, `tasks.manage`, `tasks.view_team` | Agenda y tareas |
| `documents.view` / `documents.manage` | Documentos |
| `finance.view` / `finance.manage` | Finanzas |
| `reports.view` | Informes |
| `records.delete` | Eliminación lógica de registros |
| `terms.configure` | Reglas de términos y calendario |

- La aplicación impide quitar el último administrador.
- Los permisos se verifican en el servidor, en cada página y en cada acción. Ocultar un botón es solo una ayuda visual.

## 4. Autenticación y sesiones

- Contraseñas con **scrypt** y sal aleatoria. Política: mínimo 10 caracteres, con letras y números.
- Token de sesión aleatorio de 32 bytes. En la base solo se guarda su **SHA-256**.
- Cookie `lx_session` con `HttpOnly`, `SameSite=Lax` y `Secure` en producción.
- Vigencia de 7 días (`SESSION_DAYS`) y cierre por inactividad a las 12 horas (`SESSION_IDLE_HOURS`). Al cerrar sesión, la sesión se elimina en el servidor.
- Bloqueo tras 8 intentos fallidos por correo en 15 minutos.
- Los usuarios creados por un administrador reciben una contraseña temporal y deben cambiarla en el primer ingreso.
- Las Server Actions de Next.js validan el origen de la petición (protección CSRF).

## 5. Integridad y auditoría

- **No hay borrado físico** de información jurídica ni financiera: el rol de la aplicación no tiene permiso `DELETE` sobre esas tablas. La eliminación es lógica (`deleted_at`, `deleted_by`) y exige `records.delete`.
- `audit_logs` se llena con un disparador `SECURITY DEFINER` en 21 tablas. Registra acción, usuario, IP, campos modificados, valor anterior y valor nuevo. La aplicación **no puede** modificar ni borrar la bitácora (solo tiene `SELECT`).
- Los códigos son inmutables y el historial de estados conserva el nombre del estado aunque luego se renombre.
- Los ingresos y las cuentas de cobro se anulan, no se borran.

## 6. Documentos

- Se guardan fuera de la carpeta pública, con permisos `0600` y nombre aleatorio.
- Se sirven **solo** por `/api/documentos/[id]`, que exige sesión, permiso `documents.view` y visibilidad del expediente, y responde con `Cache-Control: private, no-store`. **No existen enlaces públicos.**
- Se verifica el tipo real del archivo por sus primeros bytes (PDF, DOCX, XLSX, JPG, PNG). Un ejecutable con extensión `.pdf` se rechaza; está probado. Tamaño máximo: 25 MB. Se guarda el SHA-256 de cada versión.

## 7. Cabeceras HTTP

`X-Frame-Options: SAMEORIGIN`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: same-origin`, `Permissions-Policy` restrictiva, `Strict-Transport-Security` y `X-Robots-Tag: noindex`.

## 8. Ley 1581 de 2012 y Decreto 1074 de 2015

Qué ofrece la aplicación:

- Aceptación de la política de tratamiento de datos al registrarse.
- Separación estricta por responsable del tratamiento: cada firma es una organización.
- Control de acceso por rol y principio de mínimo privilegio. Por ejemplo, el asistente no ve finanzas.
- Trazabilidad de quién consultó o modificó qué, mediante la auditoría de escrituras.
- Datos de demostración claramente marcados (organización DEMO, insignias en la interfaz).

Qué corresponde a la firma y aún no automatiza la aplicación:

- Redactar y publicar su **política de tratamiento** y obtener la **autorización** de los titulares (clientes y contrapartes).
- Atender consultas y reclamos de los titulares en los plazos legales: 10 días hábiles para consultas y 15 para reclamos. Hoy los datos se pueden consultar, corregir y exportar con informes, pero no hay un módulo de solicitudes de titulares.
- Registrar sus bases de datos en el RNBD de la SIC si le aplica.
- Definir la retención: la información de procesos se conserva por obligaciones profesionales y disciplinarias; la supresión debe evaluarse caso a caso. La eliminación lógica la oculta, pero la conserva.

Pendientes recomendados:

- Registrar también las **lecturas** de documentos en la auditoría.
- Cifrado en reposo del almacenamiento (lo ofrecen los proveedores en la nube).
- Segundo factor de autenticación.
- Módulo de solicitudes de titulares.
