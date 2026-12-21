// DICKA · Fotos de colaboradores (Netlify Blobs, almacén "dicka-fotos").
// GET  /.netlify/functions/fotos?num=00021   cabecera x-dicka-clave  → la imagen
// POST /.netlify/functions/fotos  body: { clave, num, tipo, base64 }  → { ok }   (límite 4 MB por foto)
// Ver y subir fotos pide la clave de administración (netlify/lib/clave.mjs). Sin clave: 401; sin clave configurada: 503.
// Las claves se normalizan quitando ceros a la izquierda, para que "00021" y "21" sean la misma persona.
import { getStore } from "@netlify/blobs";
import { claveRecibida, revisarClave, estadoClave } from "../lib/clave.mjs";

export const deps = { getStore, env: () => process.env };

const STORE = "dicka-fotos";
const MAX_BYTES = 4 * 1024 * 1024;
const TIPOS = { "image/jpeg": 1, "image/png": 1 };
const json = (status, body) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" } });
const numOk = n => /^[0-9]{1,10}$/.test(String(n || ""));
export const normalizar = n => String(n || "").replace(/^0+(?=\d)/, "");

export default async function handler(req) {
  const store = deps.getStore(STORE);

  if (req.method === "GET") {
    const acceso = revisarClave(deps.env(), claveRecibida(req, null));
    if (acceso !== "ok") return json(estadoClave(acceso), { ok: false, error: acceso });
    const num = normalizar(new URL(req.url).searchParams.get("num"));
    if (!numOk(num)) return json(400, { ok: false, error: "numero_invalido" });
    const r = await store.getWithMetadata(num, { type: "arrayBuffer" }).catch(() => null);
    if (!r || !r.data) return json(404, { ok: false, error: "sin_foto" });
    const tipo = (r.metadata && r.metadata.tipo) || "image/jpeg";
    return new Response(r.data, { status: 200, headers: { "content-type": tipo, "cache-control": "private, no-store" } });
  }

  if (req.method !== "POST") return json(405, { ok: false, error: "metodo_no_permitido" });
  let body; try { body = await req.json(); } catch (e) { return json(400, { ok: false, error: "json_invalido" }); }
  const acceso = revisarClave(deps.env(), claveRecibida(req, body));
  if (acceso !== "ok") return json(estadoClave(acceso), { ok: false, error: acceso });
  const num = normalizar(body && body.num);
  if (!numOk(num)) return json(400, { ok: false, error: "numero_invalido" });
  if (!TIPOS[body.tipo]) return json(400, { ok: false, error: "tipo_no_permitido" });
  const bytes = Buffer.from(String(body.base64 || ""), "base64");
  if (!bytes.length) return json(400, { ok: false, error: "foto_vacia" });
  if (bytes.length > MAX_BYTES) return json(413, { ok: false, error: "foto_muy_grande" });
  await store.set(num, bytes, { metadata: { tipo: body.tipo } });
  return json(200, { ok: true, num });
}
