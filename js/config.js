/* ============================================================
   config.js — Datos de conexión
   Estos valores son públicos por diseño: la clave publicable
   solo sirve para hablar con Supabase, y la seguridad real
   vive en las políticas RLS de la base de datos.

   NUNCA poner aquí la service_role key ni el token del lector.
   ============================================================ */

window.CONFIG = {
  SUPABASE_URL: "https://vsaodwhezomnedguegjq.supabase.co",
  SUPABASE_KEY: "sb_publishable_VguK64kw2qg-454R6AySdQ_3yQimX9f",

  /* El usuario entra con su DNI. Supabase Auth necesita un correo,
     así que por dentro se arma <dni>@example.com */
  DOMINIO_INTERNO: "example.com",

  /* Colores de cada rol, iguales a los de la tabla roles */
  ROLES: {
    MAIN: { nombre: "Dueño",    color: "#D4A017", clase: "rol-main" },
    FIX:  { nombre: "Sistemas", color: "#00D4FF", clase: "rol-fix"  },
    TEAM: { nombre: "Asesor",   color: "#39FF14", clase: "rol-team" }
  }
};

/* dni -> correo interno */
window.dniACorreo = function (dni) {
  return String(dni).trim() + "@" + window.CONFIG.DOMINIO_INTERNO;
};
