# Estado del proyecto

Fecha de corte: diciembre de 2026.

## Qué está implementado y cómo se probó

Leyenda de la columna «Probado»:

- **U:** pruebas unitarias.
- **BD:** pruebas contra PostgreSQL real.
- **E2E:** flujo en navegador (`tests/e2e/run.mjs`).
- **C:** recorrido de todas las páginas sin errores (`tests/e2e/crawl.mjs`).

| Módulo | Funcionalidad | Probado |
|---|---|---|
| Registro y acceso | Registro con organización nueva; inicio y cierre de sesión; cambio de contraseña obligatorio; bloqueo por intentos; varias organizaciones por usuario | E2E |
| Multiempresa | RLS forzada; llaves compuestas; aislamiento de URLs y búsqueda | BD, E2E |
| Panel | 13 indicadores enlazados; alertas prioritarias; gráficas de ingresos y gastos; expedientes por estado; productividad por responsable | E2E, C |
| Clientes | Persona natural y jurídica; ficha con casos, expedientes, documentos, finanzas e historial; validación | E2E, C |
| Casos | Creación desde el cliente; expedientes asociados | E2E, C |
| Expedientes | Código `EXP-AAAA-NNN` concurrente, único e inmutable; 8 pestañas; equipo asignado; estados configurables con historial | BD, E2E, C |
| Actuaciones | Cronología; desde cada actuación se puede generar un término, una tarea, un evento o un documento, nunca de forma automática | E2E |
| Términos | Motor de días hábiles, calendario y judiciales; meses y años; festivos de Colombia; vacancia; suspensiones; trazabilidad; fecha sugerida frente a fecha confirmada con verificación humana; semáforo configurable | U, BD, E2E |
| Agenda | Vistas de día, semana y mes; 4 categorías; exportación `.ics` | E2E, C |
| Tareas | Vistas de lista, calendario, Kanban (arrastrar y soltar, con selector en móvil), mías, equipo y vencidas; convertir tarea en evento; notificación al asignado | E2E, C |
| Documentos | Carga de PDF, DOCX, XLSX, JPG y PNG con verificación del tipo real; versiones; etiquetas; vista previa; descarga autenticada | E2E |
| Finanzas | Honorarios pactados con cuotas; ingresos (con soporte); gastos; cuentas de cobro con anulación; cartera; rentabilidad por expediente, cliente y abogado; pactado y recaudado separados | E2E, C |
| Informes | 12 informes con filtros; exportación PDF y Excel; los informes financieros exigen `finance.view` | E2E, C |
| Configuración | Organización, usuarios (contraseña temporal), roles y permisos por usuario, estados, reglas de términos, calendario no hábil, umbrales de alertas | C |
| Auditoría | Bitácora inmutable con filtros | BD, E2E |
| Móvil | Menú lateral desplegable; sin desbordamiento horizontal en las pantallas principales | E2E |
| Respaldos | `backup.sh` y `restore.sh`; restauración verificada en una base separada | Manual |

Comandos usados para verificar:

```bash
npm run lint        # TypeScript sin errores
npm test            # 21 pruebas (unitarias y de base de datos)
npm run test:e2e    # 23 pasos en navegador, en desarrollo y en producción (next build + next start)
npm run test:crawl  # más de 60 páginas y las exportaciones, sin errores
```

## Limitaciones conocidas (no simuladas)

1. **Notificaciones externas.** Las alertas son internas (campana, panel y página de términos). No se envían correos, SMS ni WhatsApp. Se necesita un proveedor de correo y una tarea programada.
2. **Google Calendar y Outlook.** Solo existe la exportación `.ics`. La sincronización requiere OAuth y credenciales de cada proveedor.
3. **OCR e IA.** El modelo de datos está preparado (`extracted_text`, `extraction_meta`), pero no hay extracción ni asistente.
4. **Almacenamiento.** Es local en disco. Para producción en la nube se recomienda implementar `StorageProvider` sobre S3 o Supabase.
5. **Facturación electrónica DIAN.** No se emite. La cuenta de cobro permite registrar el número de la factura electrónica emitida en otro sistema.
6. **Reglas de términos y calendario.** Las reglas precargadas son plantillas que deben revisarse. Las suspensiones del Consejo Superior de la Judicatura y los cierres de cada despacho se registran manualmente. El sistema no consulta la Rama Judicial.
7. **Consulta de procesos.** No hay conexión con el portal de consulta de procesos de la Rama Judicial ni con TYBA.
8. **Lecturas.** La auditoría registra escrituras, no consultas.
9. **Pruebas de base de datos.** `npm test` crea organizaciones de prueba en la base configurada. Use una base de pruebas dedicada en entornos compartidos.

## Siguientes pasos sugeridos

1. Notificaciones por correo de vencimientos (tarea programada + proveedor SMTP).
2. Almacenamiento S3 con URL firmadas y cifrado en reposo.
3. Segundo factor de autenticación y auditoría de lecturas de documentos.
4. Extracción de texto (OCR) en segundo plano y búsqueda de texto completo.
5. Sincronización con Google Calendar y Outlook.
6. Módulo de solicitudes de titulares (Ley 1581 de 2012).
