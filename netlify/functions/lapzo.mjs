// DICKA · Base fija del reporte LAPZO (Netlify Blobs). Solo guarda totales agregados: sin nombres ni números de empleado.
// GET  /.netlify/functions/lapzo  → { ok, filas:[{est,curso,mes,cedis,cuenta,n}], total, actualizado, requiereClave }   (público)
// POST /.netlify/functions/lapzo  body: { clave, filas:[...] }  → reemplaza el reporte completo (solo administradores)
// La clave es la misma que la matriz: ADMIN_MATRIZ_KEY en Netlify. Si no existe, la carga no pide clave.
import { getStore } from "@netlify/blobs";

export const deps = { getStore, env: () => process.env };

const STORE = "dicka-lapzo", FILAS = "lapzo/filas", META = "lapzo/meta", MAX = 50000;
const ESTADOS = new Set(["aprobado", "progreso", "sin"]);
const json = (status, body) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" } });
const texto = x => String(x == null ? "" : x).trim().slice(0, 200);
const valida = f => f && ESTADOS.has(f.est) && Number.isFinite(Number(f.n)) && Number(f.n) > 0;

export default async function handler(req) {
  const store = deps.getStore(STORE);
  if (req.method === "GET") {
    const filas = (await store.get(FILAS, { type: "json" })) || [];
    const meta = (await store.get(META, { type: "json" })) || {};
    return json(200, { ok: true, filas, total: filas.reduce((s, f) => s + f.n, 0), actualizado: meta.actualizado || null, requiereClave: !!deps.env().ADMIN_MATRIZ_KEY });
  }
  if (req.method !== "POST") return json(405, { ok: false, error: "metodo_no_permitido" });

  let body; try { body = await req.json(); } catch (e) { return json(400, { ok: false, error: "json_invalido" }); }
  const clave = deps.env().ADMIN_MATRIZ_KEY;
  if (clave && (!body || body.clave !== clave)) return json(401, { ok: false, error: "clave_incorrecta" });
  if (!body || !Array.isArray(body.filas)) return json(400, { ok: false, error: "sin_filas" });
  if (body.filas.length > MAX) return json(413, { ok: false, error: "demasiadas_filas" });

  const limpias = body.filas.filter(valida).map(f => ({ est: f.est, curso: texto(f.curso), mes: texto(f.mes), cedis: texto(f.cedis), cuenta: texto(f.cuenta), n: Math.round(Number(f.n)) }));
  const actualizado = new Date().toISOString();
  await store.setJSON(FILAS, limpias);
  await store.setJSON(META, { actualizado });
  return json(200, { ok: true, recibidas: limpias.length, total: limpias.reduce((s, f) => s + f.n, 0), actualizado });
}
