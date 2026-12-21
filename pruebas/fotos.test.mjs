// DICKA · Pruebas internas del almacén de fotos (netlify/functions/fotos.mjs)
// Uso: node pruebas/fotos.test.mjs   (almacén en memoria; no toca la base real)
import handler, { deps, normalizar } from '../netlify/functions/fotos.mjs';

function memStore() { const m = new Map();
  return { async set(k, v, o) { m.set(k, { data: Buffer.from(v), metadata: (o && o.metadata) || {} }); },
           async getWithMetadata(k) { return m.has(k) ? m.get(k) : null; } }; }
const CLAVE = 'clave-de-prueba';
let store; const fresh = (env) => { store = memStore(); deps.getStore = () => store; deps.env = () => env || { ADMIN_MATRIZ_KEY: CLAVE }; };
const URL0 = 'https://ejemplo.netlify.app/.netlify/functions/fotos';
const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47]).toString('base64');
// Por omisión las llamadas llevan la clave de prueba; sinClave() las hace sin ella
const post = async (body, clave = CLAVE) => { const r = await handler(new Request(URL0, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(clave === null ? body : { clave, ...body }) })); return { status: r.status, j: await r.json() }; };
const get = async (q, clave = CLAVE) => handler(new Request(URL0 + q, { method: 'GET', headers: clave ? { 'x-dicka-clave': clave } : {} }));

const res = []; const t = async (name, fn) => { try { await fn(); res.push([true, name]); } catch (e) { res.push([false, name, e.message]); } };
const eq = (a, b, m) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${m || ''} esperado ${JSON.stringify(b)}, obtenido ${JSON.stringify(a)}`); };

await t('normaliza ceros a la izquierda', async () => { eq(normalizar('00021'), '21'); eq(normalizar('0'), '0'); eq(normalizar('1004'), '1004'); });
await t('con la clave sube una foto y la sirve, con ceros o sin ellos, sin caché pública', async () => { fresh();
  eq((await post({ num: '00021', tipo: 'image/png', base64: PNG })).status, 200);
  const r1 = await get('?num=21'); eq(r1.status, 200, 'sin ceros'); eq(r1.headers.get('content-type'), 'image/png');
  eq(r1.headers.get('cache-control'), 'private, no-store', 'caché');
  eq((await get('?num=00021')).status, 200, 'con ceros'); });
await t('ver o subir sin clave o con clave incorrecta → 401', async () => { fresh();
  await post({ num: '21', tipo: 'image/png', base64: PNG });
  eq((await get('?num=21', '')).status, 401, 'ver sin clave'); eq((await get('?num=21', 'mala')).status, 401, 'ver clave mala');
  eq((await post({ num: '22', tipo: 'image/png', base64: PNG }, null)).status, 401, 'subir sin clave');
  eq((await post({ num: '22', tipo: 'image/png', base64: PNG }, 'mala')).status, 401, 'subir clave mala');
  eq((await get('?num=22')).status, 404, 'no se subió'); });
await t('sin clave configurada en Netlify → 503 (falla cerrado)', async () => { fresh({});
  eq((await get('?num=21')).status, 503, 'ver'); eq((await post({ num: '21', tipo: 'image/png', base64: PNG })).status, 503, 'subir'); });
await t('foto inexistente → 404', async () => { fresh(); eq((await get('?num=999')).status, 404); });
await t('número inválido → 400 (GET y POST)', async () => { fresh();
  eq((await get('?num=../x')).status, 400); eq((await post({ num: 'A1', tipo: 'image/png', base64: PNG })).status, 400); });
await t('tipo no permitido → 400', async () => { fresh(); eq((await post({ num: '5', tipo: 'text/html', base64: PNG })).status, 400); });
await t('foto vacía → 400', async () => { fresh(); eq((await post({ num: '5', tipo: 'image/png', base64: '' })).status, 400); });
await t('foto mayor a 4 MB → 413', async () => { fresh();
  const grande = Buffer.alloc(4 * 1024 * 1024 + 1, 1).toString('base64');
  eq((await post({ num: '5', tipo: 'image/png', base64: grande })).status, 413); });
await t('GET no admite escritura (405 en otros métodos)', async () => { fresh();
  const r = await handler(new Request(URL0, { method: 'DELETE' })); eq(r.status, 405); });

const fallos = res.filter(r => !r[0]);
res.forEach(r => console.log(r[0] ? 'PASA ' : 'FALLA', r[1], r[2] || ''));
console.log(fallos.length ? `\n${fallos.length} prueba(s) fallaron` : `\nTodas las pruebas pasaron (${res.length})`);
if (fallos.length) process.exit(1);
