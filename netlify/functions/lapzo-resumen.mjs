// DICKA · Resumen de indicadores LAPZO (lo llena lapzo-actualizar-background). Público: solo totales, sin nombres.
// GET /.netlify/functions/lapzo-resumen → { ok, resumen } | 404 si todavía no hay datos
import { getStore } from "@netlify/blobs";
export const deps = { getStore };
const json = (status, body) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" } });
export default async function handler(req) {
  if (req.method !== "GET") return json(405, { ok: false, error: "metodo_no_permitido" });
  const r = await deps.getStore("dicka-lapzo").get("lapzo/resumen", { type: "json" }).catch(() => null);
  if (!r) return json(404, { ok: false, error: "sin_resumen" });
  return json(200, { ok: true, resumen: r });
}
