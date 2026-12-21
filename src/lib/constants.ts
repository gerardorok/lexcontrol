export const SPECIALTIES = ["Civil", "Familia", "Laboral", "Penal", "Administrativo", "Comercial", "Constitucional", "Tributario", "Disciplinario", "Agrario", "Otro"];
export const ID_TYPES = [
  ["CC", "Cédula de ciudadanía"], ["CE", "Cédula de extranjería"], ["NIT", "NIT"], ["PA", "Pasaporte"],
  ["TI", "Tarjeta de identidad"], ["PEP", "PEP"], ["PPT", "PPT"], ["OTRO", "Otro"],
] as const;
export const DEPARTMENTS = ["Amazonas","Antioquia","Arauca","Atlántico","Bogotá D.C.","Bolívar","Boyacá","Caldas","Caquetá","Casanare","Cauca","Cesar","Chocó","Córdoba","Cundinamarca","Guainía","Guaviare","Huila","La Guajira","Magdalena","Meta","Nariño","Norte de Santander","Putumayo","Quindío","Risaralda","San Andrés y Providencia","Santander","Sucre","Tolima","Valle del Cauca","Vaupés","Vichada"];
export const JURISDICTIONS = ["Ordinaria", "Contencioso administrativa", "Constitucional", "Disciplinaria", "Especial indígena", "Arbitral", "Administrativa (no judicial)", "Otra"];
export const MATTER_TYPES = [["judicial", "Judicial"], ["administrativo", "Administrativo"], ["extrajudicial", "Extrajudicial"], ["otro", "Otro"]] as const;
export const CASE_STATUSES = [["abierto", "Abierto"], ["en_curso", "En curso"], ["suspendido", "Suspendido"], ["cerrado", "Cerrado"]] as const;
export const CLIENT_STATUSES = [["activo", "Activo"], ["inactivo", "Inactivo"], ["potencial", "Potencial"]] as const;
export const PRIORITIES = [["baja", "Baja"], ["media", "Media"], ["alta", "Alta"], ["critica", "Crítica"]] as const;
export const TASK_STATUSES = [["pendiente", "Pendiente"], ["en_proceso", "En proceso"], ["en_revision", "En revisión"], ["completada", "Completada"], ["cancelada", "Cancelada"]] as const;
export const EVENT_CATEGORIES = [["audiencia", "Audiencia"], ["vencimiento", "Vencimiento procesal"], ["compromiso", "Compromiso profesional"], ["recordatorio", "Recordatorio"]] as const;
export const EVENT_STATUSES = [["programado", "Programado"], ["realizado", "Realizado"], ["aplazado", "Aplazado"], ["cancelado", "Cancelado"]] as const;
export const DEADLINE_STATUSES = [["por_confirmar", "Por confirmar"], ["confirmado", "Confirmado"], ["cumplido", "Cumplido"], ["cancelado", "Cancelado"]] as const;
export const COUNT_TYPES = [["habiles", "Días hábiles"], ["calendario", "Días calendario"], ["judiciales", "Días judiciales"]] as const;
export const UNITS = [["dias", "Días"], ["meses", "Meses"], ["anios", "Años"]] as const;
export const START_RULES = [["dia_siguiente", "Desde el día siguiente"], ["mismo_dia", "Desde el mismo día"]] as const;
export const NON_WORKING_KINDS = [["festivo", "Festivo"], ["vacancia_judicial", "Vacancia judicial"], ["suspension_terminos", "Suspensión de términos"], ["cierre_despacho", "Cierre del despacho"], ["otro", "Otro"]] as const;
export const PROCEEDING_TYPES = ["Auto admisorio", "Auto inadmisorio", "Auto que libra mandamiento de pago", "Auto de trámite", "Auto interlocutorio", "Sentencia", "Notificación personal", "Notificación por estado", "Notificación por aviso", "Traslado", "Audiencia", "Memorial radicado", "Recurso interpuesto", "Requerimiento", "Decreto de pruebas", "Fallo de tutela", "Resolución administrativa", "Otra"];
export const DOC_CATEGORIES = [["demanda", "Demanda"], ["contestacion", "Contestación"], ["memorial", "Memorial"], ["providencia", "Providencia"], ["poder", "Poder"], ["contrato", "Contrato"], ["prueba", "Prueba"], ["comprobante", "Comprobante"], ["correspondencia", "Correspondencia"], ["identificacion", "Identificación"], ["otro", "Otro"]] as const;
export const FEE_TYPES = [["fijo", "Honorario fijo"], ["cuota_litis", "Cuota litis (por resultado)"], ["mixto", "Mixto"], ["por_hora", "Por hora"], ["iguala", "Iguala mensual"]] as const;
export const INCOME_KINDS = [["anticipo", "Anticipo"], ["pago_parcial", "Pago parcial / abono"], ["pago_total", "Pago total"], ["honorario_resultado", "Honorario por resultado"], ["reembolso_gasto", "Gasto reembolsado"], ["otro", "Otro ingreso"]] as const;
export const PAYMENT_METHODS = [["transferencia", "Transferencia"], ["efectivo", "Efectivo"], ["consignacion", "Consignación"], ["tarjeta", "Tarjeta"], ["cheque", "Cheque"], ["otro", "Otro"]] as const;
export const EXPENSE_CATEGORIES = [["notificaciones", "Notificaciones"], ["transporte", "Transporte"], ["peritajes", "Peritajes"], ["gastos_judiciales", "Gastos judiciales"], ["copias", "Copias"], ["certificaciones", "Certificaciones"], ["honorarios_terceros", "Honorarios de terceros"], ["administrativos", "Gastos administrativos"], ["otros", "Otros"]] as const;
export const EXPENSE_STATUSES = [["pagado", "Pagado"], ["pendiente", "Pendiente de pago"], ["anulado", "Anulado"]] as const;

export const label = (list: readonly (readonly [string, string])[], v: string | null | undefined) =>
  list.find(([k]) => k === v)?.[1] ?? v ?? "—";

/** Tipos de archivo admitidos y sus firmas (magic bytes). */
export const ALLOWED_FILES: Record<string, { mime: string; magic: number[] }> = {
  pdf: { mime: "application/pdf", magic: [0x25, 0x50, 0x44, 0x46] },
  docx: { mime: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", magic: [0x50, 0x4b, 0x03, 0x04] },
  xlsx: { mime: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", magic: [0x50, 0x4b, 0x03, 0x04] },
  jpg: { mime: "image/jpeg", magic: [0xff, 0xd8, 0xff] },
  jpeg: { mime: "image/jpeg", magic: [0xff, 0xd8, 0xff] },
  png: { mime: "image/png", magic: [0x89, 0x50, 0x4e, 0x47] },
};
export const MAX_FILE_MB = 25;
