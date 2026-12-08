import { createHmac, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { supabaseClaveSecreta } from "@/lib/entorno";

/**
 * EL PIN DEL ANFITRIÓN, GUARDADO (solo servidor)
 * ==============================================
 * El PIN nunca se guarda ni se escribe en ningún registro. Lo que queda es
 *
 *     scrypt( HMAC-SHA256(clave_del_servidor, usuario + ":" + pin), sal_al_azar )
 *
 * La clave del servidor (`claveDelPin`) NO está en la base de datos: si alguien se llevara solo la tabla,
 * no podría probar los 10 000 PIN de 4 dígitos por su cuenta. Con la clave del servidor
 * y la base a la vez ya no hay protección: ahí manda el freno de intentos (lib/acceso-anfitrion.ts).
 *
 * Formato guardado: `scrypt$<sal hex>$<hash hex>`.
 */

/**
 * La clave que acompaña al PIN. `ANFITRION_PIN_CLAVE` si existe; si no, la clave secreta de
 * Supabase (que ya está en el servidor y no en la base). OJO: con la de Supabase, rotarla
 * invalida los PIN guardados (cada cliente tendría que elegir uno nuevo); ver docs/rotacion-credenciales.md.
 */
function claveDelPin(): string {
  return process.env.ANFITRION_PIN_CLAVE?.trim() || supabaseClaveSecreta();
}

const LARGO = 32;
const COSTO = { N: 16384, r: 8, p: 1 };

function previo(usuario: string, pin: string): Buffer {
  return createHmac("sha256", claveDelPin()).update(`${usuario}:${pin}`).digest();
}

function derivar(entrada: Buffer, sal: Buffer): Promise<Buffer> {
  return new Promise((resolver, rechazar) => {
    scrypt(entrada, sal, LARGO, COSTO, (error, clave) => (error ? rechazar(error) : resolver(clave)));
  });
}

export async function hashearPin(usuario: string, pin: string): Promise<string> {
  const sal = randomBytes(16);
  const clave = await derivar(previo(usuario, pin), sal);
  return `scrypt$${sal.toString("hex")}$${clave.toString("hex")}`;
}

export async function verificarPin(usuario: string, pin: string, guardado: string | null | undefined): Promise<boolean> {
  const partes = (guardado ?? "").split("$");
  // Sin usuario real se hace igual el trabajo de derivar, para que no se note por el tiempo.
  const sal = partes.length === 3 && partes[0] === "scrypt" ? Buffer.from(partes[1], "hex") : randomBytes(16);
  const esperado = partes.length === 3 ? Buffer.from(partes[2], "hex") : Buffer.alloc(LARGO);
  const clave = await derivar(previo(usuario, pin), sal);
  return partes.length === 3 && clave.length === esperado.length && timingSafeEqual(clave, esperado);
}

// ---------------------------------------------------------------------------
// Con la base (solo servidor; el cliente de la base se pasa de fuera para poder probarlo)
// ---------------------------------------------------------------------------

import type { SupabaseClient } from "@supabase/supabase-js";
import { normalizarUsuario, problemaDeUsuario, revisarAcceso } from "./acceso-anfitrion";

/** Guarda (o reemplaza) el acceso de un pedido. Devuelve un error entendible, o null si salió bien. */
export async function guardarAcceso(
  admin: SupabaseClient,
  pedidoId: string,
  entrada: { usuario: string; telefono: string; pin: string }
): Promise<{ ok: true; usuario: string; telefono: string } | { ok: false; error: string; campo?: "usuario" | "telefono" | "pin" }> {
  const r = revisarAcceso(entrada);
  if (!r.ok) return r;

  const { error } = await admin.from("accesos_anfitrion").upsert(
    {
      pedido_id: pedidoId,
      usuario: r.usuario,
      telefono: r.telefono,
      pin_hash: await hashearPin(r.usuario, r.pin),
      pin_largo: r.pin.length,
      // Un PIN nuevo empieza limpio: si estaba bloqueado, el cliente que lo cambia no se queda fuera.
      intentos_fallidos: 0,
      bloqueos_seguidos: 0,
      bloqueado_hasta: null,
      actualizado_en: new Date().toISOString(),
    },
    { onConflict: "pedido_id" }
  );
  if (error) {
    if (error.code === "23505") return { ok: false, error: "Ese usuario ya lo usa otra persona. Elige otro.", campo: "usuario" };
    return { ok: false, error: "No pudimos guardar tu acceso. Inténtalo otra vez." };
  }
  return { ok: true, usuario: r.usuario, telefono: r.telefono };
}

export type ResultadoEntrada =
  | { ok: true; token: string | null }
  | { ok: false };

/**
 * Entra con usuario + PIN. Cualquier fallo es el MISMO resultado (`{ ok: false }`): usuario que no
 * existe, PIN equivocado y acceso bloqueado se ven igual desde fuera, para que nadie pueda ir
 * descubriendo qué usuarios existen. El freno de intentos lo lleva la base (`intentar_acceso_anfitrion`).
 */
export async function entrarConPin(admin: SupabaseClient, usuarioEscrito: string, pin: string): Promise<ResultadoEntrada> {
  const usuario = normalizarUsuario(usuarioEscrito);
  const pinValido = /^(\d{4}|\d{6})$/.test(pin ?? "");

  if (problemaDeUsuario(usuario) || !pinValido) {
    await verificarPin("usuario.falso", "0000", null); // mismo trabajo, mismo tiempo
    return { ok: false };
  }

  const { data, error } = await admin.rpc("intentar_acceso_anfitrion", { p_usuario: usuario });
  if (error) throw new Error(`intentar_acceso_anfitrion: ${error.message}`);
  const fila = (Array.isArray(data) ? data[0] : data) as { pedido_id: string; pin_hash: string | null; permitido: boolean } | undefined;

  if (!fila || !fila.permitido) {
    await verificarPin(usuario, pin, null);
    return { ok: false };
  }
  if (!(await verificarPin(usuario, pin, fila.pin_hash))) return { ok: false };

  await admin.rpc("acceso_anfitrion_correcto", { p_usuario: usuario });

  const { data: invitacion } = await admin
    .from("invitaciones")
    .select("token_lista")
    .eq("pedido_id", fila.pedido_id)
    .not("token_lista", "is", null)
    .order("creado_en", { ascending: false })
    .limit(1)
    .maybeSingle();
  return { ok: true, token: (invitacion as { token_lista: string | null } | null)?.token_lista ?? null };
}
