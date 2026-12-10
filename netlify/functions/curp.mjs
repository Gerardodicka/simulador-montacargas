// DICKA · CURP de cada colaborador (Netlify Blobs, almacén APARTE de la matriz pública)
// POST /.netlify/functions/curp  body: { accion:"leer" }                                 → { ok, curps:{ "<num>": "CURP…" } }   (abierta: sin clave)
//      body: { clave, accion:"guardar", num, curp }                                 → { ok }                               (solo administradores)
// La CURP nunca sale por la matriz (que es pública). Guardar requiere ADMIN_MATRIZ_KEY; leer no.
import { getStore } from "@netlify/blobs";

export const deps = { getStore, env: () => process.env };

const STORE = "dicka-curp", MAPA = "curp/mapa";
const json = (status, body) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" } });
const CURP_RE = /^[A-Z]{4}\d{6}[HM][A-Z]{2}[A-Z]{3}[A-Z0-9]\d$/;
const numOk = n => /^[0-9A-Za-z-]{1,20}$/.test(String(n || ""));

export default async function handler(req) {
  if (req.method !== "POST") return json(405, { ok: false, error: "metodo_no_permitido" });
  let body; try { body = await req.json(); } catch (e) { return json(400, { ok: false, error: "json_invalido" }); }
  const store = deps.getStore(STORE);
  const mapa = (await store.get(MAPA, { type: "json" }).catch(() => null)) || {};

  // Lectura abierta (sin clave): el listado muestra CURP y DC-3 a quien abre la página.
  if (body && body.accion === "leer") return json(200, { ok: true, curps: mapa });

  // Cualquier cambio requiere la clave de administración.
  const clave = deps.env().ADMIN_MATRIZ_KEY;
  if (!clave) return json(403, { ok: false, error: "sin_clave_configurada" });
  if (!body || body.clave !== clave) return json(401, { ok: false, error: "clave_incorrecta" });
  if (body.accion === "guardarVarios") {
    if (!body.curps || typeof body.curps !== "object") return json(400, { ok: false, error: "sin_curps" });
    let guardadas = 0, rechazadas = 0;
    for (const [num0, curp0] of Object.entries(body.curps)) {
      const num = String(num0).trim(), curp = String(curp0 || "").trim().toUpperCase();
      if (!numOk(num) || !CURP_RE.test(curp)) { rechazadas++; continue; }
      mapa[num] = curp; guardadas++;
    }
    await store.setJSON(MAPA, mapa);
    return json(200, { ok: true, guardadas, rechazadas });
  }
  if (body.accion === "guardar") {
    const num = String(body.num || "").trim(), curp = String(body.curp || "").trim().toUpperCase();
    if (!numOk(num)) return json(400, { ok: false, error: "numero_invalido" });
    if (!CURP_RE.test(curp)) return json(400, { ok: false, error: "curp_invalida" });
    mapa[num] = curp;
    await store.setJSON(MAPA, mapa);
    return json(200, { ok: true });
  }
  return json(400, { ok: false, error: "accion_invalida" });
}
