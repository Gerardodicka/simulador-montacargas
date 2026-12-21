// DICKA · Pruebas internas del almacén de CURP (netlify/functions/curp.mjs)
// Uso: node pruebas/curp.test.mjs   (almacén en memoria; no toca la base real)
import handler, { deps } from '../netlify/functions/curp.mjs';

function memStore() { const m = new Map();
  return { async get(k, o) { if (!m.has(k)) return null; const v = m.get(k); return o && o.type === 'json' ? JSON.parse(v) : v; },
           async setJSON(k, v) { m.set(k, JSON.stringify(v)); } }; }
const CLAVE = 'clave-de-prueba', CURP = 'GOHF850101HDFNRR09';
let store; const fresh = (env) => { store = memStore(); deps.getStore = () => store; deps.env = () => env || { ADMIN_MATRIZ_KEY: CLAVE }; };
const URL0 = 'https://ejemplo.netlify.app/.netlify/functions/curp';
const call = async (method, body) => { const r = await handler(new Request(URL0, { method, headers: { 'content-type': 'application/json' }, body: body ? JSON.stringify(body) : undefined })); return { status: r.status, j: await r.json() }; };

const res = []; const t = async (name, fn) => { try { await fn(); res.push([true, name]); } catch (e) { res.push([false, name, e.message]); } };
const eq = (a, b, m) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${m || ''} esperado ${JSON.stringify(b)}, obtenido ${JSON.stringify(a)}`); };

await t('sin clave configurada en Netlify, leer y guardar → 503 (falla cerrado)', async () => { fresh({});
  eq((await call('POST', { clave: CLAVE, accion: 'leer' })).status, 503, 'leer');
  eq((await call('POST', { clave: CLAVE, accion: 'guardar', num: '1', curp: CURP })).status, 503, 'guardar'); });
await t('leer sin clave o con clave incorrecta → 401 y no devuelve CURP', async () => { fresh();
  await call('POST', { clave: CLAVE, accion: 'guardar', num: '1', curp: CURP });
  const r = await call('POST', { accion: 'leer' }); eq(r.status, 401, 'sin clave'); eq(r.j.curps, undefined, 'sin datos');
  eq((await call('POST', { clave: 'mala', accion: 'leer' })).status, 401, 'clave mala'); });
await t('GET no está permitido (la CURP nunca se consulta sin clave en la URL)', async () => { fresh();
  eq((await call('GET')).status, 405); });
await t('guardar sin clave o con clave incorrecta → 401 y no guarda', async () => { fresh();
  eq((await call('POST', { accion: 'guardar', num: '1', curp: CURP })).status, 401, 'sin clave');
  eq((await call('POST', { clave: 'cualquiera', accion: 'guardarVarios', curps: { '2': CURP } })).status, 401, 'clave distinta');
  eq((await call('POST', { clave: CLAVE, accion: 'leer' })).j.curps, {}, 'no se guardó nada'); });
await t('la clave del tablero (TABLERO_EJECUTIVO_CLAVE) también abre', async () => { fresh({ TABLERO_EJECUTIVO_CLAVE: 'clave-tablero-prueba' });
  eq((await call('POST', { clave: 'clave-tablero-prueba', accion: 'leer' })).status, 200); });
await t('guardar y leer con clave correcta', async () => { fresh();
  eq((await call('POST', { clave: CLAVE, accion: 'guardar', num: '529', curp: CURP.toLowerCase() })).j.ok, true);
  eq((await call('POST', { clave: CLAVE, accion: 'leer' })).j.curps, { '529': CURP }, 'se guarda en mayúsculas'); });
await t('CURP con formato inválido → 400', async () => { fresh();
  eq((await call('POST', { clave: CLAVE, accion: 'guardar', num: '1', curp: 'ABC123' })).status, 400);
  eq((await call('POST', { clave: CLAVE, accion: 'guardar', num: '1', curp: 'GOHF850101XDFNRR09' })).status, 400, 'sexo inválido'); });
await t('número de empleado inválido → 400', async () => { fresh();
  eq((await call('POST', { clave: CLAVE, accion: 'guardar', num: '', curp: CURP })).status, 400);
  eq((await call('POST', { clave: CLAVE, accion: 'guardar', num: '1 2<script>', curp: CURP })).status, 400); });
await t('guardar varias CURP de una vez; las inválidas se cuentan aparte', async () => { fresh();
  const r = (await call('POST', { clave: CLAVE, accion: 'guardarVarios', curps: { '529': CURP, '3637': 'ABC', '5791': CURP.toLowerCase() } })).j;
  eq(r.guardadas, 2, 'guardadas'); eq(r.rechazadas, 1, 'rechazadas');
  eq((await call('POST', { clave: CLAVE, accion: 'leer' })).j.curps, { '529': CURP, '5791': CURP }, 'mapa'); });
await t('acción desconocida → 400', async () => { fresh(); eq((await call('POST', { clave: CLAVE, accion: 'borrar' })).status, 400); });

const fallos = res.filter(r => !r[0]);
res.forEach(r => console.log(r[0] ? 'PASA ' : 'FALLA', r[1], r[2] ? '→ ' + r[2] : ''));
console.log(`\n${res.length - fallos.length}/${res.length} pruebas de CURP pasan`);
if (fallos.length) process.exit(1);
