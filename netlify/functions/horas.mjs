// DICKA · Base de horas de vuelo (control de montacarguistas). Solo totales por operador, sin nombres.
// GET  /.netlify/functions/horas              → { ok, operadores:[registros], total, actualizado, requiereClave }
// GET  /.netlify/functions/horas?num=10457   → { ok, num, encontrado, registros:[...], acumulado:{metaP,realP,metaS,realS} }
// POST /.netlify/functions/horas  body: { clave, controles:[{k,num?,origen?,ruta,cedis,metaP,realP,metaS,realS,estatus}] } → agrega o actualiza por k
//      Captura manual: k es un identificador único por registro (cada captura queda como registro propio) y num el número de empleado.
//      Archivo: k es un hash del nombre del operador; volver a cargar el mismo control lo actualiza. El nombre nunca se guarda.
// Clave: ADMIN_MATRIZ_KEY en Netlify (la misma de la matriz y LAPZO). Si no existe, la carga no pide clave.
import { getStore } from "@netlify/blobs";

export const deps = { getStore, env: () => process.env };

const STORE = "dicka-horas", OPS = "horas/operadores", MAX = 5000;
const json = (status, body) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" } });
const texto = x => String(x == null ? "" : x).trim().slice(0, 120);
const num = x => { const n = Number(x); return Number.isFinite(n) && n >= 0 && n <= 100000 ? n : null; };
const idValido = k => typeof k === "string" && /^[a-zA-Z0-9-]{8,128}$/.test(k);
const numValido = n => typeof n === "string" && /^\d{1,12}$/.test(n);
const aRegistro = ({ k, ...resto }) => resto;

export default async function handler(req) {
  const store = deps.getStore(STORE);
  if (req.method === "GET") {
    const mapa = (await store.get(OPS, { type: "json" })) || {};
    const url = new URL(req.url);
    const num = url.searchParams.get("num");
    if (num !== null) {
      const cur = String(num).trim();
      const registros = Object.values(mapa).filter(r => r.num === cur).map(aRegistro);
      const acumulado = registros.reduce((a, r) => ({ metaP: a.metaP + r.metaP, realP: a.realP + r.realP, metaS: a.metaS + r.metaS, realS: a.realS + r.realS }), { metaP: 0, realP: 0, metaS: 0, realS: 0 });
      return json(200, { ok: true, num: cur, encontrado: registros.length > 0, registros, acumulado });
    }
    const operadores = Object.values(mapa).map(aRegistro);
    const actualizado = operadores.reduce((m, o) => (o.actualizado > m ? o.actualizado : m), "") || null;
    return json(200, { ok: true, operadores, total: operadores.length, actualizado, requiereClave: !!deps.env().ADMIN_MATRIZ_KEY });
  }
  if (req.method !== "POST") return json(405, { ok: false, error: "metodo_no_permitido" });

  let body; try { body = await req.json(); } catch (e) { return json(400, { ok: false, error: "json_invalido" }); }
  const clave = deps.env().ADMIN_MATRIZ_KEY;
  if (clave && (!body || body.clave !== clave)) return json(401, { ok: false, error: "clave_incorrecta" });
  // Borrar los registros capturados de un número de empleado (solo administradores)
  if (typeof body.borrarNum === "string") {
    const cur = texto(body.borrarNum);
    if (!cur || !/^\d{1,12}$/.test(cur)) return json(400, { ok: false, error: "numero_invalido" });
    const mapa = (await store.get(OPS, { type: "json" })) || {};
    let borrados = 0;
    for (const k of Object.keys(mapa)) { if (mapa[k].num === cur) { delete mapa[k]; borrados++; } }
    await store.setJSON(OPS, mapa);
    return json(200, { ok: true, borrados, total: Object.keys(mapa).length });
  }
  if (!body || !Array.isArray(body.controles)) return json(400, { ok: false, error: "sin_controles" });
  if (body.controles.length > MAX) return json(413, { ok: false, error: "demasiadas_filas" });

  const mapa = (await store.get(OPS, { type: "json" })) || {};
  const actualizado = new Date().toISOString();
  let agregados = 0, actualizados = 0;
  for (const c of body.controles) {
    const vals = { metaP: num(c && c.metaP), realP: num(c && c.realP), metaS: num(c && c.metaS), realS: num(c && c.realS) };
    if (!idValido(c && c.k) || Object.values(vals).some(v => v === null)) continue;
    const nro = c.num === undefined || c.num === null || c.num === "" ? null : (numValido(String(c.num)) ? String(c.num) : undefined);
    if (nro === undefined) continue;
    const existia = !!mapa[c.k];
    const nombre = c.origen === "manual" ? texto(c.nombre) : "";
    mapa[c.k] = Object.assign({ k: c.k, num: nro, nombre, origen: c.origen === "manual" ? "manual" : "archivo", ruta: texto(c.ruta) || "SIN RUTA", cedis: texto(c.cedis) || "SIN CEDIS", estatus: texto(c.estatus) || "SIN ESTATUS", actualizado }, vals);
    existia ? actualizados++ : agregados++;
  }
  await store.setJSON(OPS, mapa);
  return json(200, { ok: true, agregados, actualizados, total: Object.keys(mapa).length, actualizado });
}
