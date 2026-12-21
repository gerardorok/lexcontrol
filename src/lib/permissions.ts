/** Catálogo de permisos. Los roles son configurables por organización. */
export const PERMISSIONS = {
  "org.manage": "Administrar organización, usuarios y roles",
  "audit.view": "Consultar auditoría",
  "clients.view": "Ver clientes",
  "clients.manage": "Crear y editar clientes",
  "matters.view_all": "Ver todos los casos y expedientes (sin esto: solo los asignados)",
  "matters.manage": "Crear y editar casos y expedientes",
  "proceedings.manage": "Registrar actuaciones y términos",
  "agenda.manage": "Gestionar agenda",
  "tasks.manage": "Gestionar tareas",
  "tasks.view_team": "Ver tareas del equipo",
  "documents.view": "Ver y descargar documentos",
  "documents.manage": "Cargar y editar documentos",
  "finance.view": "Ver información financiera",
  "finance.manage": "Registrar información financiera",
  "reports.view": "Generar informes",
  "records.delete": "Eliminar registros jurídicos o financieros (borrado lógico auditado)",
  "terms.configure": "Configurar reglas de términos y calendario judicial",
} as const;
export type Permission = keyof typeof PERMISSIONS;
export const ALL_PERMISSIONS = Object.keys(PERMISSIONS) as Permission[];

export function effectivePermissions(role: string[], extra: string[], revoked: string[]): Set<Permission> {
  const s = new Set<string>([...role, ...extra]);
  for (const r of revoked) s.delete(r);
  return new Set([...s].filter((x): x is Permission => x in PERMISSIONS));
}
