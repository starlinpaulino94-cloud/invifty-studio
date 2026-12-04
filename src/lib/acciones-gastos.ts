"use server";

import { revalidatePath } from "next/cache";
import { crearClienteServidor } from "./supabase/servidor";
import { exigirPermiso, registrarAccion } from "./auditoria";
import { validarGasto, MONEDAS, CANALES_CON_GASTO } from "./gastos";
import { filasDeImportacion, parsearCsv, type MapeoCsv, type OpcionesImportacion } from "./gastos-csv";
import { registrarError } from "./registro";

/**
 * GASTOS POR CANAL: cargar, importar y anular
 * ============================================
 * Registrar gasto pide el mismo permiso que registrar pagos; anularlo, el de
 * anular pagos. Un gasto NO se borra: se anula con motivo y firma, como el
 * dinero. Todo queda en auditoría. Nunca lanza hacia la pantalla: { ok, error }.
 */

type Resultado = { ok: boolean; error?: string };

async function agenciaExiste(supabase: Awaited<ReturnType<typeof crearClienteServidor>>, id: string | null): Promise<boolean> {
  if (!id) return true;
  const { data } = await supabase.from("agencias").select("id").eq("id", id).maybeSingle();
  return !!data;
}

const MENSAJE_SIN_MIGRAR = "No se pudo guardar. ¿Corriste la migración de gastos por canal (20261210090000)?";

export async function registrarGasto(formData: FormData): Promise<Resultado> {
  try {
    const supabase = await crearClienteServidor();
    const quien = await exigirPermiso(supabase, "registrar_pagos");

    const v = validarGasto({
      canal: formData.get("canal"),
      agenciaId: formData.get("agencia_id") || null,
      plataforma: formData.get("plataforma"),
      campana: formData.get("campana"),
      desde: formData.get("desde"),
      hasta: formData.get("hasta"),
      monto: formData.get("monto"),
      moneda: formData.get("moneda"),
      tasaCambio: formData.get("tasa_cambio"),
      nota: formData.get("nota"),
    });
    if (!v.ok) return { ok: false, error: v.error };
    const g = v.gasto;
    if (!(await agenciaExiste(supabase, g.agenciaId))) return { ok: false, error: "Esa agencia no existe." };

    const clave = String(formData.get("clave_idempotencia") ?? "").trim().slice(0, 64) || null;
    const { data, error } = await supabase
      .from("gastos_canal")
      .insert({
        canal: g.canal, agencia_id: g.agenciaId, plataforma: g.plataforma, campana: g.campana,
        desde: g.desde, hasta: g.hasta, monto: g.monto, moneda: g.moneda, tasa_cambio: g.tasaCambio,
        nota: g.nota, fuente: "manual", clave_idempotencia: clave, creado_por: quien.id,
      })
      .select("id")
      .single();
    // Doble clic: la misma clave ya está guardada. No es un error.
    if (error?.code === "23505") return { ok: true };
    if (error || !data) {
      registrarError("gastos-canal", error ?? new Error("sin respuesta"), { paso: "registrar" });
      return { ok: false, error: MENSAJE_SIN_MIGRAR };
    }

    await registrarAccion(supabase, quien, "gasto:registrar", "gasto_canal", data.id as string, {
      canal: g.canal, monto: g.monto, moneda: g.moneda, monto_dop: g.montoDop, desde: g.desde, hasta: g.hasta, campana: g.campana,
    });
    revalidatePath("/panel/canales/gastos");
    return { ok: true };
  } catch (err) {
    registrarError("gastos-canal", err, { paso: "registrar" });
    return { ok: false, error: err instanceof Error ? err.message : "No se pudo registrar el gasto." };
  }
}

export async function anularGasto(gastoId: string, motivo: string): Promise<Resultado> {
  try {
    const supabase = await crearClienteServidor();
    const quien = await exigirPermiso(supabase, "anular_pagos");
    const m = (motivo ?? "").replace(/\s+/g, " ").trim().slice(0, 300);
    if (m.length < 5) return { ok: false, error: "Escribe el motivo de la anulación (mínimo 5 letras)." };

    const { data, error } = await supabase
      .from("gastos_canal")
      .update({ anulado_en: new Date().toISOString(), anulado_por: quien.id, motivo_anulacion: m })
      .eq("id", gastoId)
      .is("anulado_en", null)
      .select("id, canal, monto_dop")
      .maybeSingle();
    if (error) {
      registrarError("gastos-canal", error, { paso: "anular" });
      return { ok: false, error: "No se pudo anular el gasto." };
    }
    if (!data) return { ok: false, error: "Ese gasto no existe o ya estaba anulado." };

    await registrarAccion(supabase, quien, "gasto:anular", "gasto_canal", gastoId, {
      canal: data.canal as string, monto_dop: Number(data.monto_dop), motivo: m,
    });
    revalidatePath("/panel/canales/gastos");
    return { ok: true };
  } catch (err) {
    registrarError("gastos-canal", err, { paso: "anular" });
    return { ok: false, error: err instanceof Error ? err.message : "No se pudo anular el gasto." };
  }
}

export async function importarGastosCsv(
  texto: string,
  mapeo: MapeoCsv,
  opciones: OpcionesImportacion
): Promise<Resultado & { nuevas?: number; repetidas?: number; totalDop?: number; errores?: string[] }> {
  try {
    const supabase = await crearClienteServidor();
    const quien = await exigirPermiso(supabase, "registrar_pagos");

    // El servidor vuelve a validar TODO: lo que mostró la vista previa no es de fiar.
    if (!MONEDAS.includes(opciones.moneda) || !CANALES_CON_GASTO.includes(opciones.canal)) {
      return { ok: false, error: "Canal o moneda inválidos." };
    }
    const r = filasDeImportacion(parsearCsv(texto), mapeo, opciones);
    if (!r.ok) return { ok: false, error: "El archivo tiene problemas y no se guardó nada.", errores: r.errores };
    if (!(await agenciaExiste(supabase, opciones.agenciaId))) return { ok: false, error: "Esa agencia no existe." };

    // ¿Cuáles ya estaban? (mismo periodo + misma campaña): se respetan, no se tocan.
    const huellas = r.filas.map((f) => f.huella);
    const { data: existentes, error: errorLectura } = await supabase
      .from("gastos_canal")
      .select("huella_importacion")
      .in("huella_importacion", huellas);
    if (errorLectura) {
      registrarError("gastos-canal", errorLectura, { paso: "importar-leer" });
      return { ok: false, error: MENSAJE_SIN_MIGRAR };
    }
    const ya = new Set((existentes ?? []).map((e) => e.huella_importacion as string));
    const nuevas = r.filas.filter((f) => !ya.has(f.huella));

    if (nuevas.length > 0) {
      // Una sola sentencia: o entran todas o no entra ninguna.
      const { error } = await supabase.from("gastos_canal").insert(
        nuevas.map((f) => ({
          canal: f.canal, agencia_id: f.agenciaId, plataforma: f.plataforma, campana: f.campana,
          desde: f.desde, hasta: f.hasta, monto: f.monto, moneda: f.moneda, tasa_cambio: f.tasaCambio,
          nota: f.nota, fuente: "csv", huella_importacion: f.huella, creado_por: quien.id,
        }))
      );
      if (error) {
        registrarError("gastos-canal", error, { paso: "importar-guardar" });
        return { ok: false, error: error.code === "23505" ? "Otra persona importó lo mismo a la vez. Recarga y revisa." : MENSAJE_SIN_MIGRAR };
      }
    }

    const totalNuevoDop = nuevas.reduce((s, f) => s + f.montoDop, 0);
    await registrarAccion(supabase, quien, "gasto:importar", "gasto_canal", null, {
      filas_nuevas: nuevas.length, filas_repetidas: r.filas.length - nuevas.length, total_dop: Math.round(totalNuevoDop * 100) / 100,
      canal: opciones.canal, plataforma: opciones.plataforma,
    });
    revalidatePath("/panel/canales/gastos");
    return { ok: true, nuevas: nuevas.length, repetidas: r.filas.length - nuevas.length, totalDop: Math.round(totalNuevoDop * 100) / 100 };
  } catch (err) {
    registrarError("gastos-canal", err, { paso: "importar" });
    return { ok: false, error: err instanceof Error ? err.message : "No se pudo importar." };
  }
}
