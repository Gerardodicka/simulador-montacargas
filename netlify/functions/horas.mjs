// DICKA · Base de horas de vuelo (control de montacarguistas). Solo totales por operador, sin nombres.
// GET  /.netlify/functions/horas  → { ok, operadores:[{ruta,cedis,metaP,realP,metaS,realS,estatus,actualizado}], total, actualizado, requiereClave }
// POST /.netlify/functions/horas  body: { clave, controles:[{k,ruta,cedis,metaP,realP,metaS,realS,estatus}] } → agrega o actualiza por k
//      k es un hash del nombre del operador que calcula el navegador: volver a cargar el mismo control lo actualiza.
// Clave: ADMIN_MATRIZ_KEY en Netlify (la misma de la matriz y LAPZO). Si no existe, la carga no pide clave.
import { getStore } from "@netlify/blobs";

export const deps = { getStore, env: () => process.env };

const STORE = "dicka-horas", OPS = "horas/operadores", MAX = 5000;
const json = (status, body) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" } });
const texto = x => String(x == null ? "" : x).trim().slice(0, 120);
const num = x => { const n = Number(x); return Number.isFinite(n) && n >= 0 && n <= 100000 ? n : null; };
const hashValido = k => typeof k === "string" && /^[a-f0-9]{16,128}$/.test(k);

export default async function handler(req) {
  const store = deps.getStore(STORE);
  if (req.method === "GET") {
    const mapa = (await store.get(OPS, { type: "json" })) || {};
    const operadores = Object.values(mapa).map(({ k, ...resto }) => resto);
    const actualizado = operadores.reduce((m, o) => (o.actualizado > m ? o.actualizado : m), "") || null;
    return json(200, { ok: true, operadores, total: operadores.length, actualizado, requiereClave: !!deps.env().ADMIN_MATRIZ_KEY });
  }
  if (req.method !== "POST") return json(405, { ok: false, error: "metodo_no_permitido" });

  let body; try { body = await req.json(); } catch (e) { return json(400, { ok: false, error: "json_invalido" }); }
  const clave = deps.env().ADMIN_MATRIZ_KEY;
  if (clave && (!body || body.clave !== clave)) return json(401, { ok: false, error: "clave_incorrecta" });
  if (!body || !Array.isArray(body.controles)) return json(400, { ok: false, error: "sin_controles" });
  if (body.controles.length > MAX) return json(413, { ok: false, error: "demasiadas_filas" });

  const mapa = (await store.get(OPS, { type: "json" })) || {};
  const actualizado = new Date().toISOString();
  let agregados = 0, actualizados = 0;
  for (const c of body.controles) {
    const vals = { metaP: num(c && c.metaP), realP: num(c && c.realP), metaS: num(c && c.metaS), realS: num(c && c.realS) };
    if (!hashValido(c && c.k) || Object.values(vals).some(v => v === null)) continue;
    const existia = !!mapa[c.k];
    mapa[c.k] = Object.assign({ k: c.k, ruta: texto(c.ruta) || "SIN RUTA", cedis: texto(c.cedis) || "SIN CEDIS", estatus: texto(c.estatus) || "SIN ESTATUS", actualizado }, vals);
    existia ? actualizados++ : agregados++;
  }
  await store.setJSON(OPS, mapa);
  const operadores = Object.values(mapa).map(({ k, ...resto }) => resto);
  return json(200, { ok: true, agregados, actualizados, total: operadores.length, actualizado });
}
