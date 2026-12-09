import { CATALOGO, EXTRAS, CATALOGO_ACTUALIZADO, ofertaVigente, precioVigenteDOP, type Capacidad } from "./planes";
import type { Plan } from "./tipos";

/**
 * EL CATÁLOGO QUE VE LA WEB PÚBLICA
 * ==================================
 * Construye la respuesta de GET /api/public/catalog. Es una función pura y
 * separada para poder probarla con lupa, porque su promesa es doble:
 *
 *  1. LO QUE SALE ES VERDAD: solo capacidades "activa" o "manual". Una
 *     capacidad vendida_sin_implementar NO sale — la web no puede anunciar
 *     lo que el sistema no cumple. Cuando se implemente (o se decida
 *     venderla igual), se cambia su estado en lib/planes.ts y aparece sola.
 *
 *  2. NO SALE NADA INTERNO: ni estados de capacidad, ni límites técnicos,
 *     ni notas, ni datos de nadie. La prueba de contrato lo vigila.
 *
 * `revisiones` solo sale cuando alguien la ha decidido (no es null): un
 * dato comercial sin decidir no se anuncia, se decide.
 */

export interface CapacidadPublica {
  id: string;
  nombre: string;
}

export interface PlanPublico {
  id: Plan;
  nombre: string;
  descripcion: string;
  /** El precio que se cobra HOY (con la oferta puesta, si hay una vigente). */
  precioDOP: number;
  /** Solo con oferta vigente: el precio de lista de siempre, para enseñarlo tachado. */
  precioListaDOP?: number;
  /** Solo con oferta vigente. `hasta: null` = por tiempo indefinido. */
  oferta?: { etiqueta: string; hasta: string | null };
  vigenciaMeses: number;
  /** Fotos incluidas; null = sin límite. (Infinity no viaja en JSON.) */
  limiteFotos: number | null;
  revisiones?: number;
  capacidades: CapacidadPublica[];
  disponible: boolean;
}

export interface ExtraPublico {
  id: string;
  nombre: string;
  precioDOP: number;
}

export interface CatalogoPublico {
  actualizado: string;
  moneda: "DOP";
  planes: PlanPublico[];
  extras: ExtraPublico[];
}

const esPublica = (c: Capacidad) => c.estado === "activa" || c.estado === "manual";

export function catalogoPublico(): CatalogoPublico {
  const planes = (Object.entries(CATALOGO) as [Plan, (typeof CATALOGO)[Plan]][]).map(
    ([id, ficha]): PlanPublico => {
      const plan: PlanPublico = {
        id,
        nombre: ficha.nombre,
        descripcion: ficha.descripcion,
        precioDOP: precioVigenteDOP(ficha),
        vigenciaMeses: ficha.vigenciaMeses,
        limiteFotos: Number.isFinite(ficha.limiteFotos) ? ficha.limiteFotos : null,
        capacidades: ficha.capacidades.filter(esPublica).map(({ id, nombre }) => ({ id, nombre })),
        disponible: true,
      };
      if (ficha.revisiones !== null) plan.revisiones = ficha.revisiones;
      const oferta = ofertaVigente(ficha);
      if (oferta) {
        plan.precioListaDOP = ficha.precioDOP;
        plan.oferta = { etiqueta: oferta.etiqueta, hasta: oferta.hasta };
      }
      return plan;
    }
  );

  return {
    actualizado: CATALOGO_ACTUALIZADO,
    moneda: "DOP",
    planes,
    extras: EXTRAS.filter(esPublica).map(({ id, nombre, precioDOP }) => ({ id, nombre, precioDOP })),
  };
}
