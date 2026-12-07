/**
 * LEER LA AUDITORÍA DE UNA AGENCIA — textos y resumen de cada cambio
 * ===================================================================
 * La tabla `auditoria` guarda técnico (acción + detalles). Aquí se traduce a una
 * frase que el equipo entiende y se ordenan los detalles («antes → después»).
 * Una acción que no está en la lista se muestra tal cual (no se esconde nada).
 */

export const ETIQUETAS_ACCION: Record<string, string> = {
  "agencia:crear": "Se creó la agencia",
  "agencia:activar": "Se activó la agencia",
  "agencia:desactivar": "Se puso la agencia en pausa",
  "agencia:modelo": "Cambió el modelo o el crédito",
  "agencia:entrar_como": "El equipo entró a ver su portal (soporte)",
  "agencia_cuenta:crear": "Se creó su acceso al portal",
  "agencia_cuenta:reenviar_activacion": "Se generó un enlace de activación nuevo",
  "agencia_cuenta:activar": "La agencia activó su portal",
  "agencia_cuenta:suspender": "Se suspendió su acceso",
  "agencia_cuenta:reactivar": "Se reactivó su acceso",
  "agencia_cuenta:generar_recuperacion": "Se generó un enlace para recuperar su contraseña",
  "agencia_cuenta:avisos": "La agencia cambió sus avisos por correo",
  "agencia_cuenta:acuerdo": "La agencia aceptó el acuerdo de uso",
  "cupo:paquete": "Se registró un paquete de cupos",
  "cupo:anular_paquete": "Se anuló un paquete",
  "cupo:abono": "Se registró un abono",
  "cupo:anular_abono": "Se anuló un abono",
  "cupo:ajuste": "Ajuste manual de cupos",
  "cupo:cortesia": "Se regalaron invitaciones a la agencia",
  "cupo:consumir": "Se gastó un cupo",
  "cupo:devolver": "Se devolvió un cupo",
  "cupo:no_devuelto": "No se devolvió el cupo (el diseño ya había empezado)",
  "cupo:cambio_plan": "Un cupo cambió de plan",
  "cupo:solicitar": "La agencia pidió más cupos",
  "cupo:aprobar_solicitud": "Se aprobó una solicitud de cupos",
  "cupo:rechazar_solicitud": "Se rechazó una solicitud de cupos",
  "pedido:corregir_canal": "Se corrigió el canal de origen",
  "pedido:venta_portal": "La agencia registró una venta desde su portal",
  "pedido:precio_venta_agencia": "Cambió el precio de venta",
  "pedido:editar": "Se editó la ficha del pedido",
  "pedido:cambiar_vencimiento": "Se cambió la fecha de vencimiento",
};

export const etiquetaDeAccion = (accion: string): string => ETIQUETAS_ACCION[accion] ?? accion;

const NOMBRES_DETALLE: Record<string, string> = {
  plan: "Plan", cantidad: "Cantidad", delta: "Cupos", motivo: "Motivo", monto: "Monto", metodo: "Método", email: "Correo", precio: "Precio",
  anterior: "Antes", nuevo: "Ahora", origen: "Quién", canal_anterior: "Canal antes", canal_nuevo: "Canal ahora", modelo: "Modelo", credito: "Crédito",
  limite: "Límite", comision_pct: "Comisión %", costo: "Costo", precio_venta: "Precio de venta", razon: "Razón", plan_anterior: "Plan antes",
  de: "De", a: "A", estado_anterior: "Estado antes", agencia: "Agencia", slug: "Enlace",
};

/** Pares «antes → después» cuando hay `x_anterior` y `x`; el resto, como «Nombre: valor». */
export function resumirDetalles(detalles: Record<string, unknown> | null | undefined): string[] {
  if (!detalles || typeof detalles !== "object") return [];
  const out: string[] = [];
  const usados = new Set<string>();
  const f = (v: unknown) => (v === null || v === undefined ? "—" : typeof v === "boolean" ? (v ? "sí" : "no") : String(v));
  for (const [k, v] of Object.entries(detalles)) {
    if (!k.endsWith("_anterior")) continue;
    const base = k.slice(0, -"_anterior".length);
    if (base in detalles) {
      out.push(`${NOMBRES_DETALLE[base] ?? base}: ${f(v)} → ${f(detalles[base])}`);
      usados.add(k); usados.add(base);
    }
  }
  if ("anterior" in detalles && "precio" in detalles) {
    out.push(`Precio: ${f(detalles.anterior)} → ${f(detalles.precio)}`);
    usados.add("anterior"); usados.add("precio");
  }
  for (const [k, v] of Object.entries(detalles)) {
    if (usados.has(k)) continue;
    // Los ids técnicos largos no ayudan a leer el historial.
    if (typeof v === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-/.test(v)) continue;
    out.push(`${NOMBRES_DETALLE[k] ?? k}: ${f(v)}`);
  }
  return out;
}

/** Los prefijos de acciones que pertenecen al historial de una agencia o de un pedido suyo. */
export const PREFIJOS_HISTORIAL_AGENCIA = ["agencia:", "agencia_cuenta:", "cupo:", "pedido:corregir_canal", "pedido:precio_venta_agencia", "pedido:venta_portal"] as const;
