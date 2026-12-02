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

await t('consulta por número devuelve solo sus cursos, sin nombres', async () => { fresh();
  await call('POST', { clave: CLAVE, filas: [F({ n: 2 })], detalle: { cat: { c: ['Plagas', 'Alturas'], s: ['AGAVE 1', 'CELAYA'], a: ['NAOS', 'BIC'], m: ['ENERO', 'MARZO', 'MAYO'] }, filas: [['1001', 0, 0, 0, 0, 0], ['1001', 1, 2, 1, 0, 0], ['2002', 0, 1, 2, 1, 1]] } });
  const r = await handler(new Request(URL0 + '?num=1001')); const j = await r.json();
  eq(j.encontrado, true); eq(j.cursos.length, 2); eq(j.cursos[0], { c: 'Plagas', e: 'aprobado', m: 'ENERO', s: 'AGAVE 1', a: 'NAOS' }); eq(JSON.stringify(j).includes('2002'), false);
  const otro = await (await handler(new Request(URL0 + '?num=9999'))).json(); eq(otro.encontrado, false); });
await t('la consulta general no devuelve el detalle por persona', async () => { fresh();
  await call('POST', { clave: CLAVE, filas: [F()], detalle: { cat: { c: ['Plagas'], s: ['AGAVE 1'], a: ['NAOS'], m: ['ENERO'] }, filas: [['1001', 0, 0, 0, 0, 0]] } });
  const g = await call('GET'); eq(g.j.filas.length, 1); eq('cursos' in g.j, false); eq(JSON.stringify(g.j).includes('1001'), false); });
await t('un detalle con índices fuera de rango se rechaza', async () => { fresh(); eq((await call('POST', { clave: CLAVE, filas: [F()], detalle: { cat: { c: ['A'], s: ['B'], a: ['C'], m: ['D'] }, filas: [['1', 5, 0, 0, 0, 0]] } })).status, 400); });

const fallos = res.filter(r => !r[0]);
res.forEach(r => console.log(r[0] ? '✓' : '✗', r[1], r[2] || ''));
console.log(fallos.length ? `\n${fallos.length} prueba(s) fallaron` : `\nTodas las pruebas pasaron (${res.length})`);
if (fallos.length) process.exit(1);
