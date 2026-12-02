// DICKA · Base fija del reporte LAPZO (Netlify Blobs). Solo guarda totales agregados: sin nombres ni números de empleado.
// GET  /.netlify/functions/lapzo  → { ok, filas:[{est,curso,mes,cedis,cuenta,n}], total, actualizado, requiereClave }   (público)
// POST /.netlify/functions/lapzo  body: { clave, filas:[...] }  → reemplaza el reporte completo (solo administradores)
// La clave es la misma que la matriz: ADMIN_MATRIZ_KEY en Netlify. Si no existe, la carga no pide clave.
import { getStore } from "@netlify/blobs";

export const deps = { getStore, env: () => process.env };

const STORE = "dicka-lapzo", FILAS = "lapzo/filas", META = "lapzo/meta", DET = "lapzo/detalle", MAX = 50000, MAXD = 90000;
const ESTADOS_LIST = ["aprobado", "progreso", "sin"], ESTADOS = new Set(ESTADOS_LIST);
const json = (status, body) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" } });
const texto = x => String(x == null ? "" : x).trim().slice(0, 200);
const valida = f => f && ESTADOS.has(f.est) && Number.isFinite(Number(f.n)) && Number(f.n) > 0;

export default async function handler(req) {
  const store = deps.getStore(STORE);
  if (req.method === "GET") {
    // Consulta de una persona: solo sus cursos (sin nombre, sin listado general)
    const num = new URL(req.url).searchParams.get("num");
    if (num) {
      const det = (await store.get(DET, { type: "json" })) || { cat: { c: [], s: [], a: [], m: [] }, filas: [] };
      const cur = texto(num);
      const cursos = det.filas.filter(r => r[0] === cur).map(r => ({ c: det.cat.c[r[1]], e: ESTADOS_LIST[r[2]], m: det.cat.m[r[3]], s: det.cat.s[r[4]], a: det.cat.a[r[5]] }));
      return json(200, { ok: true, num: cur, cursos, encontrado: cursos.length > 0 });
    }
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

  // Detalle por persona: { cat:{c,s,a,m} (textos una sola vez), filas:[[numero, idxCurso, idxEstatus, idxMes, idxCedis, idxCuenta], ...] }
  if (body.detalle && typeof body.detalle === "object") {
    const cat = body.detalle.cat || {}, filas = Array.isArray(body.detalle.filas) ? body.detalle.filas : [];
    if (filas.length > MAXD) return json(413, { ok: false, error: "demasiadas_filas" });
    const catL = { c: (cat.c || []).map(texto), s: (cat.s || []).map(texto), a: (cat.a || []).map(texto), m: (cat.m || []).map(texto) };
    const ok = filas.every(r => Array.isArray(r) && r.length === 6 && texto(r[0]) !== "" && Number.isInteger(r[2]) && r[2] >= 0 && r[2] < 3
      && r[1] >= 0 && r[1] < catL.c.length && r[3] >= 0 && r[3] < catL.m.length && r[4] >= 0 && r[4] < catL.s.length && r[5] >= 0 && r[5] < catL.a.length);
    if (!ok) return json(400, { ok: false, error: "detalle_invalido" });
    await store.setJSON(DET, { cat: catL, filas: filas.map(r => [texto(r[0]), r[1], r[2], r[3], r[4], r[5]]) });
  }
  const limpias = body.filas.filter(valida).map(f => ({ est: f.est, curso: texto(f.curso), mes: texto(f.mes), cedis: texto(f.cedis), cuenta: texto(f.cuenta), n: Math.round(Number(f.n)) }));
  const actualizado = new Date().toISOString();
  await store.setJSON(FILAS, limpias);
  await store.setJSON(META, { actualizado });
  return json(200, { ok: true, recibidas: limpias.length, total: limpias.reduce((s, f) => s + f.n, 0), actualizado });
}
