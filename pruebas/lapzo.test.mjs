// DICKA · Pruebas internas de la base fija del reporte LAPZO (netlify/functions/lapzo.mjs)
// Uso: node pruebas/lapzo.test.mjs   (almacén en memoria; no toca la base real)
import handler, { deps } from '../netlify/functions/lapzo.mjs';

function memStore() { const m = new Map();
  return { async get(k, o) { if (!m.has(k)) return null; const v = m.get(k); return o && o.type === 'json' ? JSON.parse(v) : v; },
           async setJSON(k, v) { m.set(k, JSON.stringify(v)); } }; }
const CLAVE = 'clave-de-prueba';
let store; const fresh = (env) => { store = memStore(); deps.getStore = () => store; deps.env = () => env || { ADMIN_MATRIZ_KEY: CLAVE }; };
const URL0 = 'https://ejemplo.netlify.app/.netlify/functions/lapzo';
const call = async (method, body) => { const r = await handler(new Request(URL0, { method, headers: { 'content-type': 'application/json' }, body: body ? JSON.stringify(body) : undefined })); return { status: r.status, j: await r.json() }; };
const F = (o = {}) => Object.assign({ est: 'aprobado', curso: 'Manejo de plagas', mes: 'ENERO', cedis: 'AGAVE 1', cuenta: 'NAOS', n: 10 }, o);

const res = []; const t = async (name, fn) => { try { await fn(); res.push([true, name]); } catch (e) { res.push([false, name, e.message]); } };
const eq = (a, b, m) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${m || ''} esperado ${JSON.stringify(b)}, obtenido ${JSON.stringify(a)}`); };

await t('sin reporte guardado devuelve lista vacía', async () => { fresh(); const r = await call('GET'); eq(r.status, 200); eq(r.j.filas, []); eq(r.j.total, 0); });
await t('sin clave → 401 cuando hay ADMIN_MATRIZ_KEY', async () => { fresh(); eq((await call('POST', { filas: [F()] })).status, 401); eq((await call('GET')).j.total, 0); });
await t('con la clave correcta guarda el reporte y suma el total', async () => { fresh();
  const r = await call('POST', { clave: CLAVE, filas: [F(), F({ est: 'sin', n: 5 })] }); eq(r.j.recibidas, 2); eq(r.j.total, 15); eq((await call('GET')).j.total, 15); });
await t('cada carga reemplaza el reporte completo (no duplica)', async () => { fresh();
  await call('POST', { clave: CLAVE, filas: [F({ n: 10 })] }); await call('POST', { clave: CLAVE, filas: [F({ n: 7 })] });
  const g = await call('GET'); eq(g.j.filas.length, 1); eq(g.j.total, 7); });
await t('descarta estatus no válidos y filas sin conteo', async () => { fresh();
  const r = await call('POST', { clave: CLAVE, filas: [F(), F({ est: 'raro' }), F({ n: 0 })] }); eq(r.j.recibidas, 1); });
await t('sin ADMIN_MATRIZ_KEY la carga no pide clave', async () => { fresh({}); eq((await call('POST', { filas: [F()] })).status, 200); eq((await call('GET')).j.requiereClave, false); });
await t('más de 50 000 filas → 413', async () => { fresh(); eq((await call('POST', { clave: CLAVE, filas: Array.from({ length: 50001 }, () => F()) })).status, 413); });

const fallos = res.filter(r => !r[0]);
res.forEach(r => console.log(r[0] ? '✓' : '✗', r[1], r[2] || ''));
console.log(fallos.length ? `\n${fallos.length} prueba(s) fallaron` : `\nTodas las pruebas pasaron (${res.length})`);
if (fallos.length) process.exit(1);
