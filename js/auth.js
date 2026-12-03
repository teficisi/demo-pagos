/* ============================================================
   auth.js — Ingreso, sesión y roles
   El usuario escribe su DNI; por dentro se convierte en correo.
   El rol real SIEMPRE sale de la base de datos, nunca de la
   tarjeta que el usuario eligió en pantalla.
   ============================================================ */

import { createClient } from "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm";

export const sb = createClient(
  window.CONFIG.SUPABASE_URL,
  window.CONFIG.SUPABASE_KEY,
  { auth: { persistSession: true, autoRefreshToken: true } }
);

/* ------------------------------------------------------------
   Ingresar con DNI y contraseña.
   rolElegido: 'MAIN' | 'FIX' | 'TEAM' — solo para comprobar que
   el usuario entró por la puerta correcta.
   Devuelve { ok, perfil, error }
   ------------------------------------------------------------ */
export async function ingresar(dni, contrasena, rolElegido) {
  dni = String(dni || "").trim();

  if (!/^[0-9]{8}$/.test(dni)) {
    return { ok: false, error: "El DNI debe tener 8 dígitos." };
  }
  if (!contrasena) {
    return { ok: false, error: "Escribe tu contraseña." };
  }

  const { data, error } = await sb.auth.signInWithPassword({
    email: window.dniACorreo(dni),
    password: contrasena
  });

  if (error) {
    /* Mensaje amable para el usuario, y el técnico aparte para poder diagnosticar */
    const crudo = (error.message || "").toLowerCase();
    let amable = "DNI o contraseña incorrectos.";
    if (crudo.includes("email not confirmed"))
      amable = "La cuenta existe pero no está confirmada. Avisa a Sistemas.";
    else if (crudo.includes("too many") || crudo.includes("rate limit"))
      amable = "Demasiados intentos seguidos. Espera un minuto y vuelve a probar.";
    else if (crudo.includes("failed to fetch") || crudo.includes("network"))
      amable = "No hay conexión con el servidor.";
    return { ok: false, error: amable, detalle: error.message, codigo: error.status };
  }

  const perfil = await cargarPerfil(data.user.id);

  if (!perfil) {
    await sb.auth.signOut();
    return { ok: false, error: "Tu usuario existe pero no tiene perfil. Avisa a Sistemas." };
  }
  if (!perfil.activo) {
    await sb.auth.signOut();
    return { ok: false, error: "Tu cuenta está desactivada. Avisa a Sistemas." };
  }
  if (rolElegido && perfil.rol !== rolElegido) {
    const real = window.CONFIG.ROLES[perfil.rol];
    await sb.auth.signOut();
    return {
      ok: false,
      error: "Esa no es tu puerta. Tu usuario es de tipo " + (real ? real.nombre : perfil.rol) + "."
    };
  }

  await registrarActividad(perfil, "sesion", null, "ingresar");
  return { ok: true, perfil };
}

/* Trae el perfil de la base */
export async function cargarPerfil(idUsuario) {
  const { data, error } = await sb
    .from("perfiles")
    .select("id, dni, nombres, apellidos, correo, foto_url, rol, tema, activo")
    .eq("id", idUsuario)
    .maybeSingle();

  if (error) return null;
  return data;
}

/* Perfil de quien tiene la sesión abierta, o null */
export async function perfilActual() {
  const { data: { session } } = await sb.auth.getSession();
  if (!session) return null;
  return cargarPerfil(session.user.id);
}

/* Manda a index.html si no hay sesión; devuelve el perfil si la hay */
export async function exigirSesion() {
  const perfil = await perfilActual();
  if (!perfil || !perfil.activo) {
    window.location.replace("index.html");
    return null;
  }
  return perfil;
}

export async function salir(perfil) {
  if (perfil) await registrarActividad(perfil, "sesion", null, "salir");
  await sb.auth.signOut();
  window.location.replace("index.html");
}

/* ------------------------------------------------------------
   Bitácora de actividad. Nunca detiene la operación si falla.
   ------------------------------------------------------------ */
export async function registrarActividad(perfil, entidad, entidadId, accion, detalle) {
  if (!perfil) return;
  try {
    await sb.from("actividad").insert({
      perfil_id: perfil.id,
      rol: perfil.rol,
      entidad: entidad,
      entidad_id: entidadId ? String(entidadId) : null,
      accion: accion,
      detalle: detalle || null
    });
  } catch (_) { /* la bitácora no bloquea nada */ }
}

/* ------------------------------------------------------------
   Permisos de pantalla. La regla de verdad vive en Postgres;
   esto solo evita mostrar botones que igual serían rechazados.
   ------------------------------------------------------------ */
export const puede = {
  administrarAsesores: (p) => p && (p.rol === "MAIN" || p.rol === "FIX"),
  verActividad:        (p) => p && p.rol === "FIX",
  verTodosLosPagos:    (p) => p && (p.rol === "MAIN" || p.rol === "FIX"),
  cuadrarDia:          (p) => p && (p.rol === "MAIN" || p.rol === "FIX"),
  verificarPagos:      (p) => !!p
};

/* ------------------------------------------------------------
   Tema claro / oscuro
   ------------------------------------------------------------ */
export function aplicarTema(tema) {
  const t = tema === "oscuro" ? "oscuro" : "claro";
  document.documentElement.setAttribute("data-tema", t);
  try { localStorage.setItem("tema", t); } catch (_) {}
  return t;
}

export function temaGuardado() {
  try { return localStorage.getItem("tema") || "claro"; } catch (_) { return "claro"; }
}

export async function guardarTema(perfil, tema) {
  aplicarTema(tema);
  if (!perfil) return;
  try { await sb.from("perfiles").update({ tema }).eq("id", perfil.id); } catch (_) {}
}
