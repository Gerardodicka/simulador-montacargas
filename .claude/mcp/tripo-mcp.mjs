#!/usr/bin/env node
/* MCP de Tripo 3D para DICKA Play (servidor stdio, sin dependencias).
   Genera modelos 3D (texto o imagen), los riguea, les aplica animaciones, los convierte (FBX/GLB/...) y los descarga.
   API v3 de Tripo (https://openapi.tripo3d.ai), rutas tomadas del SDK oficial tripo3d 1.0.1 (PyPI).
   Seguridad y privacidad:
   - La clave NO vive aquí ni en el repositorio: se toma de la variable TRIPO_API_KEY o, en la nube de Claude Code,
     el proxy de red la inyecta en las peticiones a openapi.tripo3d.ai (aquí se manda un marcador).
   - Lo que se sube (imágenes) sale del dispositivo hacia Tripo: nunca fotos de personas reales, documentos,
     psicometría ni datos de colaboradores; solo bocetos o referencias de objetos/personajes genéricos.
   - Cada generación gasta créditos de la cuenta de Tripo: no se reintenta solo. */
import fs from 'node:fs';
import path from 'node:path';

const BASE = (process.env.TRIPO_BASE_URL || 'https://openapi.tripo3d.ai').replace(/\/$/, '');
const KEY = process.env.TRIPO_API_KEY || 'tsk_proxy';   /* marcador: el proxy lo reemplaza por la clave guardada */
const VERSION = '1.0.0';
const ANIMACIONES = ['preset:idle', 'preset:walk', 'preset:run', 'preset:dive', 'preset:climb', 'preset:jump', 'preset:slash', 'preset:shoot', 'preset:hurt', 'preset:fall', 'preset:turn', 'preset:quadruped:walk', 'preset:hexapod:walk'];

async function api(method, ruta, cuerpo, extra = {}) {
  const r = await fetch(BASE + ruta, { method, headers: { Authorization: 'Bearer ' + KEY, ...(cuerpo && !(cuerpo instanceof FormData) ? { 'Content-Type': 'application/json' } : {}), ...extra }, body: cuerpo ? (cuerpo instanceof FormData ? cuerpo : JSON.stringify(cuerpo)) : undefined });
  const txt = await r.text(); let j; try { j = JSON.parse(txt); } catch (e) { throw new Error(`Tripo ${r.status}: ${txt.slice(0, 300)}`); }
  if (!r.ok || (j.code !== undefined && j.code !== 0) || j.status === 'error') throw new Error(`Tripo ${r.status} código ${j.code}: ${j.message || txt.slice(0, 300)}${j.suggestion ? ' · ' + j.suggestion : ''}`);
  return 'data' in j ? j.data : j;
}
const crear = async (ruta, cuerpo) => { const d = await api('POST', ruta, cuerpo); if (!d || !d.task_id) throw new Error('Respuesta sin task_id: ' + JSON.stringify(d).slice(0, 300)); return d.task_id; };
const limpio = o => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && v !== null && v !== ''));

/* entrada: ruta local (se sube), URL o file_token / task_id */
async function entrada(v) {
  if (!v) throw new Error('Falta la entrada (ruta, URL, file_token o task_id)');
  if (fs.existsSync(v) && fs.statSync(v).isFile()) return (await subir(v)).file_token;
  return v;
}
async function subir(ruta) {
  const st = fs.statSync(ruta); if (st.size > 50 * 1024 * 1024) throw new Error('Archivo mayor a 50 MB: no soportado por este MCP');
  const fd = new FormData(); fd.append('file', new Blob([fs.readFileSync(ruta)]), path.basename(ruta));
  const d = await api('POST', '/v3/files', fd); if (!d.file_token) throw new Error('Subida sin file_token'); return { file_token: d.file_token };
}
const tarea = id => api('GET', '/v3/tasks/' + encodeURIComponent(id));
const FINAL = ['success', 'failed', 'cancelled', 'banned', 'expired', 'unknown'];
async function esperar(id, maxSeg) { const t0 = Date.now(); let ms = 2000; for (;;) { const t = await tarea(id); if (FINAL.includes(t.status)) return t; if ((Date.now() - t0) / 1000 > maxSeg) return t; await new Promise(r => setTimeout(r, ms)); ms = Math.min(ms * 2, 15000); } }
function urls(t) { const o = (t && t.output) || {}, u = {}; for (const [k, v] of Object.entries(o)) if (typeof v === 'string' && /^https?:/.test(v)) u[k] = v; return u; }
const resumen = t => ({ task_id: t.task_id, tipo: t.type, estado: t.status, avance: t.progress, salidas: Object.keys(urls(t)), error: t.error_msg || t.message || undefined });

async function descargar(id, carpeta) {
  if (!carpeta || !path.isAbsolute(carpeta)) throw new Error('carpeta debe ser una ruta absoluta');
  fs.mkdirSync(carpeta, { recursive: true }); const t = await tarea(id); if (t.status !== 'success') throw new Error(`La tarea está en estado ${t.status}`);
  const hechos = {}, vistos = new Map();
  for (const [k, u] of Object.entries(urls(t))) { if (vistos.has(u)) { hechos[k] = vistos.get(u); continue; }
    const ext = path.extname(new URL(u).pathname) || (/image/.test(k) ? '.jpg' : /video/.test(k) ? '.mp4' : '.glb'), dest = path.join(carpeta, `${id}_${k.replace(/_url$/, '')}${ext}`);
    const r = await fetch(u); if (!r.ok) { hechos[k] = `error ${r.status}`; continue; } fs.writeFileSync(dest, Buffer.from(await r.arrayBuffer())); hechos[k] = dest; vistos.set(u, dest); }
  return hechos;
}

const B = { type: 'boolean' }, N = { type: 'number' }, S = d => ({ type: 'string', description: d });
const GEN = { face_limit: { type: 'integer', description: 'Máximo de caras (polígonos); bajo para celular, p. ej. 10000' }, texture: B, pbr: B, texture_quality: S('standard | detailed'), geometry_quality: S('standard | detailed'), quad: B, smart_low_poly: B, generate_parts: B, auto_size: B, model: S('Versión del modelo (por omisión v3.1-20260211)') };
const HERR = [
  { name: 'tripo_saldo', description: 'Saldo de créditos de la cuenta de Tripo.', inputSchema: { type: 'object', properties: {} },
    run: () => api('GET', '/v3/account/balance') },
  { name: 'tripo_texto_a_modelo', description: 'Crea un modelo 3D a partir de una descripción (gasta créditos). Devuelve task_id; usa tripo_esperar.', inputSchema: { type: 'object', required: ['prompt'], properties: { prompt: S('Descripción del modelo'), negative_prompt: S('Qué evitar'), ...GEN } },
    run: a => crear('/v3/generation/text-to-model', limpio({ model: 'v3.1-20260211', ...a })).then(task_id => ({ task_id })) },
  { name: 'tripo_imagen_a_modelo', description: 'Crea un modelo 3D desde una imagen: ruta local (se sube a Tripo), URL o file_token (gasta créditos). Solo imágenes genéricas: nunca fotos de personas reales ni documentos de la empresa.', inputSchema: { type: 'object', required: ['imagen'], properties: { imagen: S('Ruta local, URL o file_token'), orientation: S('default | align_image'), texture_alignment: S('original_image | geometry'), ...GEN } },
    run: async a => { const { imagen, ...r } = a; return { task_id: await crear('/v3/generation/image-to-model', limpio({ model: 'v3.1-20260211', ...r, input: await entrada(imagen) })) }; } },
  { name: 'tripo_riggear', description: 'Pone esqueleto a un modelo generado (gasta créditos). spec mixamo deja huesos compatibles con los avatares DICKA.', inputSchema: { type: 'object', required: ['task_id'], properties: { task_id: S('Tarea del modelo'), rig_type: S('biped | quadruped | hexapod | octopod | avian | serpentine | aquatic | others'), spec: S('tripo | mixamo | actorcore | unity | unreal | vrm'), model: S('v1.0-20240301 | v2.5-20260210 | v3.0-20260909'), out_format: S('glb | fbx') } },
    run: async a => { const { task_id, ...r } = a; return { task_id: await crear('/v3/animations/rig', limpio({ input: task_id, ...r })) }; } },
  { name: 'tripo_animar', description: 'Aplica hasta 5 animaciones prediseñadas a un modelo con esqueleto (gasta créditos).', inputSchema: { type: 'object', required: ['task_id', 'animaciones'], properties: { task_id: S('Tarea riggeada'), animaciones: { type: 'array', items: { type: 'string', enum: ANIMACIONES }, maxItems: 5 }, out_format: S('glb | fbx'), animate_in_place: B, export_with_geometry: B } },
    run: async a => { const { task_id, animaciones, ...r } = a; return { task_id: await crear('/v3/animations/retarget', limpio({ input: task_id, ...(animaciones.length === 1 ? { animation: animaciones[0] } : { animations: animaciones }), ...r })) }; } },
  { name: 'tripo_convertir', description: 'Convierte un modelo a otro formato (GLTF, USDZ, FBX, OBJ, STL, 3MF) con límite de caras y tamaño de textura.', inputSchema: { type: 'object', required: ['task_id', 'formato'], properties: { task_id: S('Tarea origen'), formato: S('GLTF | USDZ | FBX | OBJ | STL | 3MF'), face_limit: { type: 'integer' }, texture_size: { type: 'integer', description: 'p. ej. 1024 para web' }, texture_format: S('JPEG | PNG | WEBP ...'), quad: B, with_animation: B, pivot_to_center_bottom: B, scale_factor: N, fbx_preset: S('blender | 3dsmax | mixamo') } },
    run: async a => { const { task_id, formato, ...r } = a; return { task_id: await crear('/v3/models/convert', limpio({ input: task_id, format: formato, ...r })) }; } },
  { name: 'tripo_tarea', description: 'Estado de una tarea (en cola, corriendo, éxito, falla) y sus salidas.', inputSchema: { type: 'object', required: ['task_id'], properties: { task_id: S('ID de la tarea') } },
    run: a => tarea(a.task_id).then(resumen) },
  { name: 'tripo_esperar', description: 'Espera a que una tarea termine (hasta max_segundos, 600 por omisión) y devuelve su estado. No reintenta ni crea tareas.', inputSchema: { type: 'object', required: ['task_id'], properties: { task_id: S('ID de la tarea'), max_segundos: N } },
    run: a => esperar(a.task_id, a.max_segundos || 600).then(resumen) },
  { name: 'tripo_descargar', description: 'Descarga los archivos de una tarea terminada (modelo, vista previa) a una carpeta local absoluta. Las URL firmadas caducan: descarga pronto.', inputSchema: { type: 'object', required: ['task_id', 'carpeta'], properties: { task_id: S('ID de la tarea'), carpeta: S('Ruta absoluta de destino') } },
    run: a => descargar(a.task_id, a.carpeta) },
];

/* ---- JSON-RPC 2.0 por stdio (una línea por mensaje) ---- */
const enviar = m => process.stdout.write(JSON.stringify(m) + '\n');
async function manejar(m) {
  const { id, method, params } = m; if (id === undefined) return;   /* notificaciones */
  try {
    if (method === 'initialize') return enviar({ jsonrpc: '2.0', id, result: { protocolVersion: (params && params.protocolVersion) || '2024-11-05', capabilities: { tools: {} }, serverInfo: { name: 'tripo-dicka', version: VERSION } } });
    if (method === 'ping') return enviar({ jsonrpc: '2.0', id, result: {} });
    if (method === 'tools/list') return enviar({ jsonrpc: '2.0', id, result: { tools: HERR.map(({ run, ...h }) => h) } });
    if (method === 'tools/call') { const h = HERR.find(x => x.name === params.name); if (!h) throw new Error('Herramienta desconocida: ' + params.name);
      try { const r = await h.run(params.arguments || {}); return enviar({ jsonrpc: '2.0', id, result: { content: [{ type: 'text', text: JSON.stringify(r, null, 1) }] } }); }
      catch (e) { return enviar({ jsonrpc: '2.0', id, result: { isError: true, content: [{ type: 'text', text: String(e.message || e) }] } }); } }
    enviar({ jsonrpc: '2.0', id, error: { code: -32601, message: 'Método no soportado: ' + method } });
  } catch (e) { enviar({ jsonrpc: '2.0', id, error: { code: -32603, message: String(e.message || e) } }); }
}
let buf = ''; process.stdin.setEncoding('utf8');
process.stdin.on('data', d => { buf += d; let i; while ((i = buf.indexOf('\n')) >= 0) { const l = buf.slice(0, i).trim(); buf = buf.slice(i + 1); if (!l) continue; let m; try { m = JSON.parse(l); } catch (e) { continue; } pend++; manejar(m).finally(() => { pend--; if (fin && !pend) process.exit(0); }); } });
let pend = 0, fin = false; process.stdin.on('end', () => { fin = true; if (!pend) process.exit(0); });
