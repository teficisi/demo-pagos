/* ============================================================
   pagos.js — Las tarjetas de pago y su verificación
   ============================================================ */

import { puede } from "./auth.js";
import { registrarVerificacion, soles, horaRelativa, fechaHora, historialDePago } from "./datos.js";

/* Un pago es "nuevo" durante sus primeros 2 minutos */
const VENTANA_NUEVO = 120000;

export function esNuevo(pago) {
  return pago.estado === "pendiente" &&
         (Date.now() - new Date(pago.ocurrido_en).getTime()) < VENTANA_NUEVO;
}

/* ------------------------------------------------------------
   Dibuja una tarjeta de pago
   ------------------------------------------------------------ */
export function tarjetaDePago(pago, perfil, alCambiar) {
  const nuevo = esNuevo(pago);
  const estado = pago.estado || "pendiente";

  const caja = el("article", "pago-tarjeta pago-" + estado + (nuevo ? " pago-nuevo" : ""));

  /* --- fila de arriba: monto y estado --- */
  const arriba = el("div", "pago-arriba");
  arriba.appendChild(el("div", "pago-monto", soles(pago.monto)));

  const insignias = el("div", "pago-insignias");
  if (nuevo) insignias.appendChild(el("span", "pago-estado pago-estado-nuevo", "Nuevo"));
  /* Que nadie confunda un pago de prueba con dinero real */
  if (pago.fuente === "simulacion")
    insignias.appendChild(el("span", "pago-estado pago-estado-simulado", "SIMULADO"));
  insignias.appendChild(el("span", "pago-estado pago-estado-" + estado, {
    pendiente: "Sin verificar", verificado: "Verificado", enviado: "Enviado"
  }[estado] || estado));
  arriba.appendChild(insignias);
  caja.appendChild(arriba);

  /* --- nombre --- */
  caja.appendChild(el("div", "pago-nombre", pago.nombre_remitente || "Sin nombre"));

  /* --- código de seguridad, destacado --- */
  if (pago.cod_seguridad) {
    const cod = el("div", "pago-codigo");
    cod.appendChild(el("span", "pago-codigo-rotulo", "Código"));
    cod.appendChild(el("span", "pago-codigo-valor", pago.cod_seguridad));
    cod.appendChild(el("span", "pago-codigo-ayuda", "pídeselo al cliente"));
    caja.appendChild(cod);
  }

  /* --- canal y hora --- */
  const meta = el("div", "pago-meta");
  const pastilla = el("span", "pago-canal", pago.canal_nombre || pago.canal);
  pastilla.style.background = pago.canal_color || "#888";
  meta.appendChild(pastilla);
  meta.appendChild(el("span", null, horaRelativa(pago.ocurrido_en)));
  if (pago.cod_operacion) meta.appendChild(el("span", null, "op. " + pago.cod_operacion));
  caja.appendChild(meta);

  /* --- quién lo verificó --- */
  if (pago.verificado_por_nombre && estado !== "pendiente") {
    caja.appendChild(el("div", "pago-firma",
      "Por " + pago.verificado_por_nombre + " · " + fechaHora(pago.verificado_en)));
  }

  /* --- aviso de confianza --- */
  if (pago.confianza === "baja") {
    caja.appendChild(el("div", "pago-confianza",
      "Detectado por notificación, sin confirmar con el banco"));
  }

  /* --- acciones --- */
  const acciones = el("div", "pago-acciones");

  if (puede.verificarPagos(perfil)) {
    if (estado === "pendiente") {
      acciones.appendChild(boton("Verificar", "boton boton-verificar",
        () => accion(pago, perfil, "verificado", alCambiar)));
    } else if (estado === "verificado") {
      acciones.appendChild(boton("Marcar enviado", "boton boton-chico",
        () => accion(pago, perfil, "enviado", alCambiar)));
      acciones.appendChild(boton("Deshacer", "boton-enlace",
        () => accion(pago, perfil, "deshecho", alCambiar)));
    } else {
      acciones.appendChild(boton("Deshacer", "boton-enlace",
        () => accion(pago, perfil, "verificado", alCambiar)));
    }
  }

  acciones.appendChild(boton("Historial", "boton-enlace", () => verHistorial(pago)));
  caja.appendChild(acciones);

  return caja;
}

async function accion(pago, perfil, queAccion, alCambiar) {
  const r = await registrarVerificacion(perfil, pago.id, queAccion);
  if (!r.ok) { alert(r.error); return; }
  if (alCambiar) alCambiar();
}

/* ------------------------------------------------------------
   Historial de un pago, en una ventana simple
   ------------------------------------------------------------ */
async function verHistorial(pago) {
  const filas = await historialDePago(pago.id);
  const fondo = el("div", "modal-fondo");
  const caja = el("div", "modal-caja");

  caja.appendChild(el("h3", null, "Historial de " + soles(pago.monto)));
  caja.appendChild(el("p", "tenue", (pago.nombre_remitente || "Sin nombre") +
    " · " + fechaHora(pago.ocurrido_en)));

  if (!filas.length) {
    caja.appendChild(el("p", "tenue", "Todavía nadie ha tocado este pago."));
  } else {
    const lista = el("ul", "modal-lista");
    filas.forEach(f => {
      const quien = f.perfiles
        ? f.perfiles.nombres + " " + f.perfiles.apellidos + " (" + f.perfiles.rol + ")"
        : "—";
      const li = el("li");
      li.appendChild(el("strong", null, {
        verificado: "Verificado", enviado: "Marcado enviado", deshecho: "Deshecho"
      }[f.accion] || f.accion));
      li.appendChild(el("span", "mini", " · " + quien + " · " + fechaHora(f.creado_en)));
      if (f.nota) li.appendChild(el("div", "tenue", f.nota));
      lista.appendChild(li);
    });
    caja.appendChild(lista);
  }

  const cerrar = boton("Cerrar", "boton", () => fondo.remove());
  cerrar.style.marginTop = "14px";
  caja.appendChild(cerrar);

  fondo.appendChild(caja);
  fondo.onclick = (e) => { if (e.target === fondo) fondo.remove(); };
  document.body.appendChild(fondo);
}

/* ------------------------------------------------------------
   Filtra la lista según estado, canal y búsqueda
   ------------------------------------------------------------ */
export function filtrar(pagos, { estado, canal, texto, soloMios, perfilId }) {
  const q = (texto || "").trim().toLowerCase();
  return pagos.filter(p => {
    if (estado && estado !== "todos" && p.estado !== estado) return false;
    if (canal && p.canal !== canal) return false;
    if (soloMios && p.verificado_por !== perfilId) return false;
    if (q) {
      const heno = [
        p.nombre_remitente, p.cod_seguridad, p.cod_operacion,
        p.verificado_por_nombre, String(p.monto), Number(p.monto).toFixed(2)
      ].join(" ").toLowerCase();
      if (heno.indexOf(q) < 0) return false;
    }
    return true;
  });
}

/* ------------------------------------------------------------
   Ayudantes
   ------------------------------------------------------------ */
function el(etiqueta, clase, texto) {
  const n = document.createElement(etiqueta);
  if (clase) n.className = clase;
  if (texto !== undefined && texto !== null) n.textContent = String(texto);
  return n;
}

function boton(texto, clase, alHacerClic) {
  const b = document.createElement("button");
  b.className = clase;
  b.type = "button";
  b.textContent = texto;
  b.onclick = alHacerClic;
  return b;
}

export { el, boton };
