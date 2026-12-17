// DICKA · Actualiza el resumen de LAPZO leyendo su API (proceso en segundo plano; puede tardar varios minutos).
// POST /.netlify/functions/lapzo-actualizar-background  → 202 (el proceso corre en segundo plano)
// Requiere la variable LAPZO_API_KEY en Netlify (clave del cliente, encabezado api-key).
// Guarda SOLO totales por sitio, CEDIS, cuenta y curso: sin nombres, CURP ni números de empleado.
import { getStore } from "@netlify/blobs";

export const deps = { getStore, env: () => process.env, fetch: (...a) => fetch(...a) };

const BASE = "https://api.lapzo.mx/api/v1";
const STORE = "dicka-lapzo", RESUMEN = "lapzo/resumen", LIMITE = 100;
const APROBADOS = new Set(["APPROVED", "ACCREDITED"]);
const SIN = new Set(["INACTIVE"]);

export function clasificar(status) {
  if (APROBADOS.has(status)) return "aprobado";
  if (SIN.has(status)) return "sin";
  return "progreso";
}

async function pedir(path, clave) {
  const r = await deps.fetch(BASE + path, { headers: { "api-key": clave, accept: "application/json" } });
  if (!r.ok) throw new Error("LAPZO respondió " + r.status + " en " + path);
  return r.json();
}

// Recorre todas las páginas de un listado paginado
async function todas(path, clave, extraer) {
  const out = []; let page = 1, pages = 1;
  do {
    const j = await pedir(path + (path.includes("?") ? "&" : "?") + "page=" + page + "&limit=" + LIMITE, clave);
    out.push(...extraer(j)); pages = j.pagination ? j.pagination.pages : 1; page++;
  } while (page <= pages);
  return out;
}

// Nombre de la propiedad (por etiqueta) → campo en custom_properties
function campoDe(props, etiqueta) {
  const p = props.find(x => String(x.label || "").trim().toUpperCase() === etiqueta);
  return p ? p.field : null;
}

export async function construirResumen(clave) {
  const props = (await pedir("/platform/properties", clave)).properties || [];
  const cSitio = campoDe(props, "SITIO"), cCedis = campoDe(props, "CEDIS"), cCuenta = campoDe(props, "CUENTA");
  const usuarios = new Map();
  await todas("/users", clave, j => j.data || j.users || []).then(lista => lista.forEach(u => {
    const cp = u.custom_properties || {};
    usuarios.set(u.id, { sitio: cSitio ? cp[cSitio] : "", cedis: cCedis ? cp[cCedis] : "", cuenta: cCuenta ? cp[cCuenta] : "" });
  }));
  const progreso = await todas("/user-lms-progress/courses", clave, j => j.data || []);
  const tot = { inscripciones: 0, aprobados: 0 }, porSitio = {}, porCedis = {}, porCuenta = {}, porCurso = {};
  const sumar = (mapa, clave2, est) => { const k = String(clave2 || "SIN DATO"); mapa[k] = mapa[k] || { inscripciones: 0, aprobado: 0, progreso: 0, sin: 0 }; mapa[k].inscripciones++; mapa[k][est]++; };
  for (const u of progreso) {
    const d = usuarios.get(u.user_id) || { sitio: "", cedis: "", cuenta: "" };
    for (const c of u.courses || []) {
      const est = clasificar(c.status);
      tot.inscripciones++; if (est === "aprobado") tot.aprobados++;
      sumar(porSitio, d.sitio, est); sumar(porCedis, d.cedis, est); sumar(porCuenta, d.cuenta, est);
      sumar(porCurso, c.name, est);
    }
  }
  const pct = o => o.inscripciones ? Math.round((o.aprobados / o.inscripciones) * 1000) / 10 : 0;
  const cierre = mapa => Object.fromEntries(Object.entries(mapa).map(([k, v]) => [k, { ...v, pct: pct({ inscripciones: v.inscripciones, aprobados: v.aprobado }) }]));
  const sitiosBajoMeta = Object.values(porSitio).filter(v => pct({ inscripciones: v.inscripciones, aprobados: v.aprobado }) < 90).length;
  return {
    actualizado: new Date().toISOString(),
    totales: { inscripciones: tot.inscripciones, aprobados: tot.aprobados, pct: pct(tot), pendientes: tot.inscripciones - tot.aprobados, sitiosBajoMeta },
    porSitio: cierre(porSitio), porCedis: cierre(porCedis), porCuenta: cierre(porCuenta), porCurso: cierre(porCurso),
  };
}

export default async function handler(req) {
  const clave = deps.env().LAPZO_API_KEY;
  if (req.method !== "POST") return new Response("método no permitido", { status: 405 });
  if (!clave) return new Response(JSON.stringify({ ok: false, error: "sin_clave_lapzo" }), { status: 503, headers: { "content-type": "application/json" } });
  const resumen = await construirResumen(clave);
  await deps.getStore(STORE).setJSON(RESUMEN, resumen);
  return new Response(JSON.stringify({ ok: true, totales: resumen.totales }), { status: 200, headers: { "content-type": "application/json" } });
}
