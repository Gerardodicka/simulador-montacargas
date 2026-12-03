// DICKA Play · Dojo de Mando: voz neuronal (humana) para los personajes
// GET  /.netlify/functions/tts?ping=1          → { ok:true } si hay clave configurada, { ok:false, motivo } si no
// GET  /.netlify/functions/tts?diag=1          → estado de cada voz (VOZ_* propia o predeterminada) sin gastar créditos
// POST /.netlify/functions/tts { texto, personaje, emocion? } → audio/mpeg con la voz del personaje (emocion: estado de ánimo de la escena, opcional)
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
/* Emoción del momento (estado de ánimo del personaje en la escena): ajusta la expresividad y, con eleven_v3, agrega una etiqueta de tono */
const EMOCIONES = [
  { re: /humill|defensiv|molest|enoj|traicion|castig|frustr|furios/i, tag: "molesto", d: { stability: -0.15, style: 0.25 } },
  { re: /miedo|nervios|tens|preocup|callad|incómod|incomod/i, tag: "nervioso", d: { stability: -0.1, style: 0.1 } },
  { re: /reflexiv|escuch|tranquil|calm|seren|interes/i, tag: "calmado", d: { stability: 0.1, style: -0.1 } },
  { re: /satisf|confiad|convenc|ganó|gano|comprometid|orgull|motivad|seguro/i, tag: "con confianza", d: { stability: -0.05, style: 0.15 } },
];
export function emocionDe(txt) { const t = String(txt || "").slice(0, 60); return EMOCIONES.find(e => e.re.test(t)) || null; }
export function ajustes(personaje, emocion, modelo) { const base = { ...ESTILO[personaje] }, e = emocionDe(emocion), cl = v => Math.max(0, Math.min(1, +v.toFixed(2)));
  if (e) { base.stability = cl(base.stability + e.d.stability); base.style = cl((base.style || 0) + e.d.style); }
  if (/v3/.test(modelo)) { base.stability = base.stability < 0.4 ? 0 : 0.5; delete base.style; }   // eleven_v3 solo acepta estabilidad 0 / 0.5 / 1
  return { ajustes: base, etiqueta: e && /v3/.test(modelo) ? `[${e.tag}] ` : "" }; }
/* #225 ElevenLabs rechaza language_code (400) en eleven_multilingual_v2 y eleven_v3: solo los modelos turbo/flash v2.5 lo aceptan.
   Por eso toda petición fallaba con 502 «proveedor-400». El español se detecta solo por el texto. */
export const aceptaIdioma = (modelo) => /(turbo|flash)_v2_5/.test(String(modelo || ""));
export function cuerpo(text, modelo, ajustesVoz) { const b = { text, model_id: modelo, voice_settings: { ...ajustesVoz, use_speaker_boost: true } }; if (aceptaIdioma(modelo)) b.language_code = "es"; return b; }
const json = (status, body) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" } });

export default async (req) => {
  const key = process.env.ELEVENLABS_API_KEY;
  if (req.method === "GET" && new URL(req.url).searchParams.get("diag") === "1") {   // diagnóstico sin costo: ¿hay clave y existe cada voz en la cuenta? (nunca devuelve la clave)
    const voces = VOCES(), out = { clave: !!key, modelo: MODEL(), voces: {} };
    for (const [k, id] of Object.entries(voces)) { const propia = !!process.env["VOZ_" + k.toUpperCase()];
      if (!key) { out.voces[k] = { id, propia, estado: "sin-clave" }; continue; }
      try { const r = await deps.fetch(`https://api.elevenlabs.io/v1/voices/${id}`, { headers: { "xi-api-key": key } }); const j = r.ok ? await r.json() : null; out.voces[k] = { id, propia, estado: r.ok ? "ok" : "error-" + r.status, nombre: j && j.name ? String(j.name).slice(0, 60) : null }; }
      catch (e) { out.voces[k] = { id, propia, estado: "red" }; } }
    return json(200, out);
  }
  if (req.method === "GET") return key ? json(200, { ok: true }) : json(200, { ok: false, motivo: "sin-clave" });
  if (req.method !== "POST") return json(405, { ok: false, motivo: "metodo" });
  if (!key) return json(501, { ok: false, motivo: "sin-clave" });
  let b; try { b = await req.json(); } catch { return json(400, { ok: false, motivo: "json" }); }
  const personaje = String(b?.personaje || "");
  const voz = VOCES()[personaje];
  if (!voz) return json(400, { ok: false, motivo: "personaje" });
  const texto = String(b?.texto || "").replace(/\s+/g, " ").trim().slice(0, 600);
  if (texto.length < 2) return json(400, { ok: false, motivo: "texto" });
  const A = ajustes(personaje, b?.emocion, MODEL());   // la emoción solo cambia el tono; no viaja ningún dato personal
  try {
    const r = await deps.fetch(`https://api.elevenlabs.io/v1/text-to-speech/${voz}?output_format=mp3_44100_64`, {
      method: "POST",
      headers: { "xi-api-key": key, "content-type": "application/json", accept: "audio/mpeg" },
      body: JSON.stringify(cuerpo(A.etiqueta + texto, MODEL(), A.ajustes)),
    });
    if (!r.ok) { let det = ""; try { det = String(await r.text()).slice(0, 200); } catch {} console.error("tts proveedor", r.status, det);   /* #225 deja rastro en los registros de Netlify (sin la clave ni el texto) */
      return json(502, { ok: false, motivo: "proveedor-" + r.status }); }
    const audio = await r.arrayBuffer();
    return new Response(audio, { status: 200, headers: { "content-type": "audio/mpeg", "cache-control": "private, max-age=86400" } });
  } catch (e) {
    return json(502, { ok: false, motivo: "red" });
  }
};
