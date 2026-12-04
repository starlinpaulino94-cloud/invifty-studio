"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { crearClienteServidor } from "./supabase/servidor";
import { crearClienteAdmin } from "./supabase/admin";
import { exigirPermiso, registrarAccion } from "./auditoria";
import { registrarError } from "./registro";
import { tokenOpaco } from "./revision";
import { avisarAgencia } from "./avisos-agencia-servidor";
import { activacionVigente, expiraActivacion, expiraRecuperacion, passwordValida } from "./cuentas";
import { correoValido } from "./agencia-acceso";

/**
 * ACCESO DE LAS AGENCIAS AL PORTAL
 * =================================
 * Calcado de acciones-cuentas.ts (el portal de clientes): el equipo crea el
 * acceso con el correo de la agencia, la agencia lo activa con SU contraseña
 * desde un enlace de un solo uso que vence, y suspender cierra por DOS puertas
 * a la vez (la cuenta pasa a «suspendida» —mi_agencia_id() devuelve null y las
 * vistas quedan vacías— y el usuario de auth queda baneado). Nada se borra.
 *
 * Las acciones del equipo exigen `gestionar_cuentas` EN EL SERVIDOR;
 * `activarAgencia` es la única pública y su credencial es el token.
 * Nunca se genera ni se manda una contraseña.
 */

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function cerrarSesionAgencia() {
  const supabase = await crearClienteServidor();
  await supabase.auth.signOut();
  redirect("/agencia/entrar");
}

export async function crearAccesoAgencia(agenciaId: string, email: string) {
  const supabase = await crearClienteServidor();
  const quien = await exigirPermiso(supabase, "gestionar_cuentas");
  if (!UUID.test(agenciaId)) throw new Error("Agencia no válida.");
  const correo = correoValido(email);
  if (!correo) throw new Error("Hace falta un correo válido: será el usuario del portal.");

  const { data: agencia } = await supabase.from("agencias").select("id").eq("id", agenciaId).maybeSingle();
  if (!agencia) throw new Error("Esa agencia no existe.");
  const { data: existente } = await supabase.from("cuentas_agencia").select("id, estado").eq("agencia_id", agenciaId).maybeSingle();
  if (existente) {
    throw new Error(
      existente.estado === "pendiente"
        ? "Esta agencia ya tiene un acceso pendiente: reenvía la activación."
        : "Esta agencia ya tiene cuenta en el portal."
    );
  }

  const token = tokenOpaco();
  const { error } = await supabase.from("cuentas_agencia").insert({
    agencia_id: agenciaId, email: correo, estado: "pendiente",
    token_activacion: token, activacion_expira: expiraActivacion(new Date()), creado_por_email: quien.email,
  });
  if (error) {
    registrarError("cuentas-agencia", error, { paso: "crear" });
    throw new Error("No se pudo crear el acceso. ¿Corriste la migración del portal de agencias (20261213090000)?");
  }
  await registrarAccion(supabase, quien, "agencia_cuenta:crear", "agencia", agenciaId, { email: correo });
  revalidatePath(`/panel/agencias/${agenciaId}`);
  return { token };
}

export async function reenviarActivacionAgencia(agenciaId: string) {
  const supabase = await crearClienteServidor();
  const quien = await exigirPermiso(supabase, "gestionar_cuentas");
  if (!UUID.test(agenciaId)) throw new Error("Agencia no válida.");
  const { data: cuenta } = await supabase.from("cuentas_agencia").select("id, estado").eq("agencia_id", agenciaId).maybeSingle();
  if (!cuenta) throw new Error("Esta agencia no tiene acceso al portal todavía.");
  if (cuenta.estado !== "pendiente") throw new Error("La cuenta ya está activada: no hay nada que reenviar.");

  const token = tokenOpaco();
  const { error } = await supabase
    .from("cuentas_agencia").update({ token_activacion: token, activacion_expira: expiraActivacion(new Date()) }).eq("id", cuenta.id);
  if (error) throw new Error("No se pudo renovar la activación.");
  await registrarAccion(supabase, quien, "agencia_cuenta:reenviar_activacion", "agencia", agenciaId);
  revalidatePath(`/panel/agencias/${agenciaId}`);
  return { token };
}

/** Cierra el portal de la agencia (RLS) y su login (auth). No borra nada. */
export async function suspenderAgencia(agenciaId: string) {
  const supabase = await crearClienteServidor();
  const quien = await exigirPermiso(supabase, "gestionar_cuentas");
  if (!UUID.test(agenciaId)) throw new Error("Agencia no válida.");
  const { data: cuenta } = await supabase.from("cuentas_agencia").select("id, usuario_id").eq("agencia_id", agenciaId).maybeSingle();
  if (!cuenta) throw new Error("Esta agencia no tiene cuenta en el portal.");

  const { error } = await supabase.from("cuentas_agencia").update({ estado: "suspendida" }).eq("id", cuenta.id);
  if (error) throw new Error("No se pudo suspender.");
  if (cuenta.usuario_id) {
    const admin = crearClienteAdmin();
    const { error: errorBan } = await admin.auth.admin.updateUserById(cuenta.usuario_id, { ban_duration: "876000h" });
    if (errorBan) registrarError("cuentas-agencia", errorBan, { nota: "suspendida en RLS, ban falló" });
  }
  await registrarAccion(supabase, quien, "agencia_cuenta:suspender", "agencia", agenciaId);
  revalidatePath(`/panel/agencias/${agenciaId}`);
}

export async function reactivarAgencia(agenciaId: string) {
  const supabase = await crearClienteServidor();
  const quien = await exigirPermiso(supabase, "gestionar_cuentas");
  if (!UUID.test(agenciaId)) throw new Error("Agencia no válida.");
  const { data: cuenta } = await supabase.from("cuentas_agencia").select("id, usuario_id, estado").eq("agencia_id", agenciaId).maybeSingle();
  if (!cuenta) throw new Error("Esta agencia no tiene cuenta en el portal.");
  if (cuenta.estado !== "suspendida") throw new Error("La cuenta no está suspendida.");

  // Una cuenta que nunca llegó a activarse (sin usuario) vuelve a «pendiente», no a «activa».
  const { error } = await supabase.from("cuentas_agencia").update({ estado: cuenta.usuario_id ? "activa" : "pendiente" }).eq("id", cuenta.id);
  if (error) throw new Error("No se pudo reactivar.");
  if (cuenta.usuario_id) {
    const admin = crearClienteAdmin();
    const { error: errorBan } = await admin.auth.admin.updateUserById(cuenta.usuario_id, { ban_duration: "none" });
    if (errorBan) registrarError("cuentas-agencia", errorBan, { nota: "reactivada en RLS, desban falló" });
  }
  await registrarAccion(supabase, quien, "agencia_cuenta:reactivar", "agencia", agenciaId);
  revalidatePath(`/panel/agencias/${agenciaId}`);
}

/** El equipo genera un enlace de recuperación (vence en horas, un solo uso). Jamás una contraseña. */
export async function generarRecuperacionAgencia(agenciaId: string) {
  const supabase = await crearClienteServidor();
  const quien = await exigirPermiso(supabase, "gestionar_cuentas");
  if (!UUID.test(agenciaId)) throw new Error("Agencia no válida.");
  const { data: cuenta } = await supabase.from("cuentas_agencia").select("id, usuario_id, email, estado").eq("agencia_id", agenciaId).maybeSingle();
  if (!cuenta?.usuario_id) throw new Error("Esta agencia no tiene cuenta activada.");
  if (cuenta.estado !== "activa") throw new Error("La cuenta no está activa: reactívala antes de recuperar la contraseña.");

  const token = tokenOpaco();
  const admin = crearClienteAdmin();
  const { error } = await admin.from("recuperaciones").insert({
    usuario_id: cuenta.usuario_id, email: cuenta.email, token, expira_en: expiraRecuperacion(new Date()), creado_por_email: quien.email,
  });
  if (error) throw new Error("No se pudo generar la recuperación.");
  await registrarAccion(supabase, quien, "agencia_cuenta:generar_recuperacion", "agencia", agenciaId);
  return { token };
}

/**
 * LA ACCIÓN PÚBLICA: la agencia activa su cuenta con el token del enlace y
 * elige su contraseña. Sin sesión todavía: la credencial es el token (un solo
 * uso, con fecha). Al terminar, la página la firma y la manda a su portal.
 */
export async function activarAgencia(token: string, password: string) {
  if (!token || !/^[a-f0-9]{32}$/i.test(token)) throw new Error("Enlace de activación no válido.");
  if (!passwordValida(password)) throw new Error("La contraseña debe tener al menos 8 caracteres.");

  const admin = crearClienteAdmin();
  const { data: cuenta, error } = await admin
    .from("cuentas_agencia")
    .select("id, agencia_id, email, estado, token_activacion, activacion_expira")
    .eq("token_activacion", token)
    .maybeSingle();
  if (error) throw new Error("No pudimos comprobar tu enlace. Inténtalo de nuevo.");
  if (!cuenta || !activacionVigente(cuenta, new Date())) {
    throw new Error("Este enlace de activación ya no sirve (venció o ya se usó). Escríbenos y te mandamos uno nuevo.");
  }

  const { data: creado, error: errorUsuario } = await admin.auth.admin.createUser({
    email: cuenta.email, password, email_confirm: true,
  });
  if (errorUsuario || !creado?.user) {
    registrarError("cuentas-agencia", errorUsuario ?? new Error("sin usuario"), { nota: "createUser falló" });
    throw new Error(
      /already|registered|exists/i.test(errorUsuario?.message ?? "")
        ? "Ese correo ya tiene un usuario. Escríbenos para resolverlo."
        : "No pudimos crear tu usuario. Inténtalo de nuevo en un momento."
    );
  }

  const { error: errorMiembro } = await admin.from("miembros_agencia").insert({
    cuenta_id: cuenta.id, usuario_id: creado.user.id, rol: "propietario", email: cuenta.email,
  });
  if (errorMiembro) {
    // Sin miembro no hay portal: se deshace el usuario para poder reintentar.
    await admin.auth.admin.deleteUser(creado.user.id);
    registrarError("cuentas-agencia", errorMiembro, { nota: "miembro falló; usuario deshecho" });
    throw new Error("No pudimos terminar la activación. Inténtalo de nuevo.");
  }

  // El token se quema SOLO si la cuenta seguía pendiente: dos clics a la vez, solo uno gana.
  const { data: activada, error: errorCuenta } = await admin
    .from("cuentas_agencia")
    .update({ usuario_id: creado.user.id, estado: "activa", token_activacion: null, activacion_expira: null })
    .eq("id", cuenta.id).eq("estado", "pendiente").select("id");
  if (errorCuenta || !activada?.length) {
    await admin.from("miembros_agencia").delete().eq("usuario_id", creado.user.id);
    await admin.auth.admin.deleteUser(creado.user.id);
    registrarError("cuentas-agencia", errorCuenta ?? new Error("ya activada"), { nota: "activación perdida; deshecha" });
    throw new Error("Este enlace ya se usó. Escríbenos si no fuiste tú.");
  }

  const { error: errorAud } = await admin.from("auditoria").insert({
    accion: "agencia_cuenta:activar", entidad: "agencia", entidad_id: cuenta.agencia_id,
    usuario_id: creado.user.id, usuario_email: cuenta.email, detalles: {},
  });
  if (errorAud) registrarError("auditoria", errorAud, { accion: "agencia_cuenta:activar" });

  await avisarAgencia(admin, "agencia_activada", cuenta.agencia_id, cuenta.email);
  return { email: cuenta.email };
}
