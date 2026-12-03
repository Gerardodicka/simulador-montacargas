// #225 Voz ElevenLabs: el cuerpo enviado debe ser válido para cada modelo (language_code solo en turbo/flash v2.5)
import assert from "node:assert/strict";
const m = await import("../netlify/functions/tts.mjs");
let ok = 0; const t = (n, f) => { f(); ok++; console.log("✅", n); };
t("multilingual_v2 sin language_code", () => assert.equal("language_code" in m.cuerpo("Hola", "eleven_multilingual_v2", {}), false));
t("eleven_v3 sin language_code", () => assert.equal("language_code" in m.cuerpo("Hola", "eleven_v3", {}), false));
t("flash_v2_5 con language_code es", () => assert.equal(m.cuerpo("Hola", "eleven_flash_v2_5", {}).language_code, "es"));
t("turbo_v2_5 con language_code es", () => assert.equal(m.cuerpo("Hola", "eleven_turbo_v2_5", {}).language_code, "es"));
process.env.ELEVENLABS_API_KEY = "prueba-falsa"; delete process.env.TTS_MODEL;
let enviado = null;
m.deps.fetch = async (url, o) => { enviado = JSON.parse(o.body); return enviado.language_code ? new Response('{"detail":"language_code not supported"}', { status: 400 }) : new Response(new Uint8Array([1, 2, 3]), { status: 200 }); };
const req = new Request("http://x/.netlify/functions/tts", { method: "POST", body: JSON.stringify({ texto: "¿Qué pasó, jefe?", personaje: "ricardo", emocion: "defensivo" }) });
const r = await m.default(req);
t("POST con el modelo predeterminado responde audio (200)", () => { assert.equal(r.status, 200); assert.equal(r.headers.get("content-type"), "audio/mpeg"); });
t("solo viaja el texto del personaje (sin datos personales)", () => assert.deepEqual(Object.keys(enviado).sort(), ["model_id", "text", "voice_settings"]));
console.log(`TTS: ${ok}/6 pruebas correctas`);
