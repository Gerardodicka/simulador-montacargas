// DICKA · Verifica la contraseña del tablero ejecutivo contra ADMIN_MATRIZ_KEY (Netlify). La clave nunca va en la página.
// Variable: TABLERO_EJECUTIVO_CLAVE (si no existe, ADMIN_MATRIZ_KEY).
// POST /.netlify/functions/acceso  body: { clave }  → { ok:true } | 401 clave_incorrecta | 503 sin_clave_configurada
export const deps = { env: () => process.env };
const json = (status, body) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" } });
export default async function handler(req) {
  if (req.method !== "POST") return json(405, { ok: false, error: "metodo_no_permitido" });
  // Contraseña propia del tablero ejecutivo (TABLERO_EJECUTIVO_CLAVE); si no existe, se usa la de administrador
  const clave = deps.env().TABLERO_EJECUTIVO_CLAVE || deps.env().ADMIN_MATRIZ_KEY;
  if (!clave) return json(503, { ok: false, error: "sin_clave_configurada" });
  let body; try { body = await req.json(); } catch (e) { return json(400, { ok: false, error: "json_invalido" }); }
  if (!body || body.clave !== clave) return json(401, { ok: false, error: "clave_incorrecta" });
  return json(200, { ok: true });
}
