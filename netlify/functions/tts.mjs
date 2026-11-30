// DICKA Play · Dojo de Mando: voz neuronal (humana) para los personajes
// GET  /.netlify/functions/tts?ping=1          → { ok:true } si hay clave configurada, { ok:false, motivo } si no
// POST /.netlify/functions/tts { texto, personaje } → audio/mpeg con la voz del personaje
// Requiere ELEVENLABS_API_KEY en Netlify (nunca en el código ni en el chat).
// Opcional: VOZ_RICARDO, VOZ_ANA, VOZ_DIRECTOR, VOZ_NARR (IDs de voz de ElevenLabs) y TTS_MODEL.
// Privacidad: solo viaja el texto que dice el personaje; el audio del micrófono nunca sale del navegador.

export const deps = { fetch: (...a) => fetch(...a) };   // punto de inyección para pruebas

const MODEL = () => process.env.TTS_MODEL || "eleven_multilingual_v2";
/* voces predeterminadas de la biblioteca de ElevenLabs (se pueden cambiar en Netlify sin tocar el código) */
const VOCES = () => ({
  ricardo: process.env.VOZ_RICARDO || "pNInz6obpgDQGcFmaJgB",
  director: process.env.VOZ_DIRECTOR || "VR6AewLTigWG4xSOukaG",
  ana: process.env.VOZ_ANA || "EXAVITQu4vr4xnSDxMaL",
  narr: process.env.VOZ_NARR || "21m00Tcm4TlvDq8ikWAM",
});
/* ajustes por personaje: Ricardo más expresivo (defensivo), Ana más contenida */
const ESTILO = { ricardo: { stability: 0.35, similarity_boost: 0.8, style: 0.45 }, ana: { stability: 0.55, similarity_boost: 0.8, style: 0.2 }, director: { stability: 0.5, similarity_boost: 0.8, style: 0.3 }, narr: { stability: 0.7, similarity_boost: 0.75, style: 0 } };
const json = (status, body) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" } });

export default async (req) => {
  const key = process.env.ELEVENLABS_API_KEY;
  if (req.method === "GET") return key ? json(200, { ok: true }) : json(200, { ok: false, motivo: "sin-clave" });
  if (req.method !== "POST") return json(405, { ok: false, motivo: "metodo" });
  if (!key) return json(501, { ok: false, motivo: "sin-clave" });
  let b; try { b = await req.json(); } catch { return json(400, { ok: false, motivo: "json" }); }
  const personaje = String(b?.personaje || "");
  const voz = VOCES()[personaje];
  if (!voz) return json(400, { ok: false, motivo: "personaje" });
  const texto = String(b?.texto || "").replace(/\s+/g, " ").trim().slice(0, 600);
  if (texto.length < 2) return json(400, { ok: false, motivo: "texto" });
  try {
    const r = await deps.fetch(`https://api.elevenlabs.io/v1/text-to-speech/${voz}?output_format=mp3_44100_64`, {
      method: "POST",
      headers: { "xi-api-key": key, "content-type": "application/json", accept: "audio/mpeg" },
      body: JSON.stringify({ text: texto, model_id: MODEL(), language_code: "es", voice_settings: { ...ESTILO[personaje], use_speaker_boost: true } }),
    });
    if (!r.ok) return json(502, { ok: false, motivo: "proveedor-" + r.status });
    const audio = await r.arrayBuffer();
    return new Response(audio, { status: 200, headers: { "content-type": "audio/mpeg", "cache-control": "private, max-age=86400" } });
  } catch (e) {
    return json(502, { ok: false, motivo: "red" });
  }
};
