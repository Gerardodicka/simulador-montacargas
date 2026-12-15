// DICKA · Base compartida de la matriz de certificaciones (Netlify Blobs)
// GET  /.netlify/functions/matriz  → { ok, filas:[...], count, actualizado }   (público: el listado es visible para todos)
// POST /.netlify/functions/matriz  body: { clave, filas:[...] }  → agrega o actualiza registros (solo administradores)
//      body: { borrar:{ num, curso, cuenta } }  → elimina el registro de esa persona y ese curso (sin clave)
//      Un registro se identifica por # EMPLEADO + CURSO + CUENTA. Lo que ya estaba y no viene en la carga se conserva.
// La clave de administrador se configura en Netlify como ADMIN_MATRIZ_KEY. Si no existe, cualquiera puede cargar.
import { getStore } from "@netlify/blobs";

// Punto de inyección para las pruebas internas (pruebas/matriz.test.mjs usa un almacén en memoria y una clave de prueba)
export const deps = { getStore, env: () => process.env };

const STORE = "dicka-matriz", FILAS = "matriz/filas", MAX = 20000;
const json = (status, body) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" } });
const norm = x => String(x == null ? "" : x).replace(/\s+/g, " ").trim().toUpperCase();
const claveDe = f => [norm(f["# EMPLEADO"] || f["EMPLEADO"]), norm(f["CURSO"]), norm(f["CUENTA"])].join("|");
// La CURP nunca se guarda ni se devuelve aquí (la matriz es pública): cualquier columna con "curp" se quita
const sinCurp = f => { const o = { ...f }; Object.keys(o).forEach(k => { if (/curp/i.test(k)) delete o[k]; }); return o; };
const valida = f => f && typeof f === "object" && norm(f["# EMPLEADO"] || f["EMPLEADO"]) !== "";

async function leer(store) { const v = await store.get(FILAS, { type: "json" }); return Array.isArray(v) ? v : []; }

export default async function handler(req) {
  const store = deps.getStore(STORE);
  if (req.method === "GET") {
    const filas = (await leer(store)).map(sinCurp);
    const meta = await store.get("matriz/meta", { type: "json" }).catch(() => null);
    return json(200, { ok: true, count: filas.length, filas, actualizado: meta && meta.actualizado || null, requiereClave: !!deps.env().ADMIN_MATRIZ_KEY });
  }
  if (req.method !== "POST") return json(405, { ok: false, error: "metodo_no_permitido" });

  let body; try { body = await req.json(); } catch (e) { return json(400, { ok: false, error: "json_invalido" }); }
  // Borrar una certificación no pide clave (igual que cargar cuando no hay ADMIN_MATRIZ_KEY)
  if (body.borrar) {
    const b = body.borrar;
    if (!b || typeof b !== "object" || norm(b.num) === "") return json(400, { ok: false, error: "sin_registro" });
    const k = [norm(b.num), norm(b.curso), norm(b.cuenta)].join("|");
    const base = (await leer(store)).map(sinCurp);
    const quedan = base.filter(f => claveDe(f) !== k);
    const borrados = base.length - quedan.length;
    if (borrados) {
      await store.setJSON(FILAS, quedan);
      await store.setJSON("matriz/meta", { actualizado: new Date().toISOString() });
    }
    return json(200, { ok: true, borrados });
  }
  // Si no hay ADMIN_MATRIZ_KEY configurada en Netlify, la carga no pide clave
  const clave = deps.env().ADMIN_MATRIZ_KEY;
  if (clave && (!body || body.clave !== clave)) return json(401, { ok: false, error: "clave_incorrecta" });
  if (!Array.isArray(body.filas)) return json(400, { ok: false, error: "sin_filas" });
  if (body.filas.length > MAX) return json(413, { ok: false, error: "demasiadas_filas" });

  const nuevas = body.filas.filter(valida).map(sinCurp);
  const base = (await leer(store)).map(sinCurp);
  const indice = new Map(); base.forEach((f, i) => indice.set(claveDe(f), i));
  let agregados = 0, actualizados = 0;
  for (const f of nuevas) {
    const k = claveDe(f);
    if (indice.has(k)) { base[indice.get(k)] = f; actualizados++; }
    else { indice.set(k, base.length); base.push(f); agregados++; }
  }
  const actualizado = new Date().toISOString();
  await store.setJSON(FILAS, base);
  await store.setJSON("matriz/meta", { actualizado });
  return json(200, { ok: true, recibidas: nuevas.length, agregados, actualizados, total: base.length, actualizado });
}
