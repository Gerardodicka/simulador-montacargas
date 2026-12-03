// DICKA · Pruebas internas de la base de horas de vuelo (netlify/functions/horas.mjs)
// Uso: node pruebas/horas.test.mjs   (almacén en memoria; no toca la base real)
import handler, { deps } from '../netlify/functions/horas.mjs';

function memStore() { const m = new Map();
  return { async get(k, o) { if (!m.has(k)) return null; const v = m.get(k); return o && o.type === 'json' ? JSON.parse(v) : v; },
           async setJSON(k, v) { m.set(k, JSON.stringify(v)); } }; }
const CLAVE = 'clave-de-prueba';
let store; const fresh = (env) => { store = memStore(); deps.getStore = () => store; deps.env = () => env || { ADMIN_MATRIZ_KEY: CLAVE }; };
const URL0 = 'https://ejemplo.netlify.app/.netlify/functions/horas';
const call = async (method, body) => { const r = await handler(new Request(URL0, { method, headers: { 'content-type': 'application/json' }, body: body ? JSON.stringify(body) : undefined })); return { status: r.status, j: await r.json() }; };
const C = (o = {}) => Object.assign({ k: 'a1b2c3d4e5f60718', ruta: 'CLAMP SIN EXPERIENCIA', cedis: 'APODACA', metaP: 80, realP: 76, metaS: 20, realS: 0, estatus: 'EN ENTRENAMIENTO' }, o);

const res = []; const t = async (name, fn) => { try { await fn(); res.push([true, name]); } catch (e) { res.push([false, name, e.message]); } };
const eq = (a, b, m) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${m || ''} esperado ${JSON.stringify(b)}, obtenido ${JSON.stringify(a)}`); };

await t('sin datos devuelve lista vacía', async () => { fresh(); const r = await call('GET'); eq(r.status, 200); eq(r.j.operadores, []); eq(r.j.total, 0); });
await t('sin clave → 401 cuando hay ADMIN_MATRIZ_KEY', async () => { fresh(); eq((await call('POST', { controles: [C()] })).status, 401); eq((await call('GET')).j.total, 0); });
await t('con la clave correcta guarda el control', async () => { fresh();
  const r = await call('POST', { clave: CLAVE, controles: [C()] }); eq(r.j.agregados, 1); eq(r.j.total, 1);
  const g = await call('GET'); eq(g.j.operadores[0].realP, 76); eq(g.j.operadores[0].ruta, 'CLAMP SIN EXPERIENCIA'); });
await t('volver a cargar el mismo operador lo actualiza, no lo duplica', async () => { fresh();
  await call('POST', { clave: CLAVE, controles: [C({ realP: 40 })] });
  const r = await call('POST', { clave: CLAVE, controles: [C({ realP: 76 })] }); eq(r.j.actualizados, 1); eq(r.j.agregados, 0);
  const g = await call('GET'); eq(g.j.total, 1); eq(g.j.operadores[0].realP, 76); });
await t('la consulta no devuelve la llave del operador ni nombres', async () => { fresh();
  await call('POST', { clave: CLAVE, controles: [C({ nombre: 'NO DEBE SALIR' })] });
  const txt = JSON.stringify(await call('GET')); eq(txt.includes('a1b2c3d4e5f60718'), false, 'llave'); eq(txt.includes('NO DEBE SALIR'), false, 'nombre'); });
await t('controles con valores inválidos se descartan', async () => { fresh();
  const r = await call('POST', { clave: CLAVE, controles: [C({ k: 'corto' }), C({ realP: -5 }), C({ metaS: 'abc' })] }); eq(r.j.agregados, 0); eq(r.j.total, 0); });
await t('sin ADMIN_MATRIZ_KEY la carga no pide clave', async () => { fresh({}); eq((await call('POST', { controles: [C()] })).status, 200); eq((await call('GET')).j.requiereClave, false); });

await t('cada captura manual queda como registro propio y se suma por número de empleado', async () => { fresh();
  await call('POST', { clave: CLAVE, controles: [C({ k: 'manual-0001-aaaa', num: '10457', origen: 'manual', realP: 40 })] });
  await call('POST', { clave: CLAVE, controles: [C({ k: 'manual-0002-bbbb', num: '10457', origen: 'manual', ruta: 'REACH CON EXPERIENCIA', realP: 30, realS: 5 })] });
  await call('POST', { clave: CLAVE, controles: [C({ k: 'manual-0003-cccc', num: '99999', origen: 'manual', realP: 80 })] });
  const g = await call('GET'); eq(g.j.total, 3, 'tres registros');
  const n = await (await handler(new Request(URL0 + '?num=10457'))).json();
  eq(n.encontrado, true); eq(n.registros.length, 2, 'dos registros del número');
  eq(n.acumulado, { metaP: 160, realP: 70, metaS: 40, realS: 5 }, 'acumulado'); });
await t('un número sin registros no encuentra nada', async () => { fresh();
  const n = await (await handler(new Request(URL0 + '?num=12345'))).json(); eq(n.encontrado, false); eq(n.acumulado.realP, 0); });
await t('un número de empleado inválido se descarta', async () => { fresh();
  const r = await call('POST', { clave: CLAVE, controles: [C({ k: 'manual-0004-dddd', num: 'ABC-1' })] }); eq(r.j.agregados, 0); });

await t('borrar por número de empleado quita solo sus registros y pide la clave', async () => { fresh();
  await call('POST', { clave: CLAVE, controles: [C({ k: 'manual-0010-aaaa', num: '10457', origen: 'manual' }), C({ k: 'manual-0011-bbbb', num: '99999', origen: 'manual' })] });
  eq((await call('POST', { borrarNum: '10457' })).status, 401, 'sin clave');
  const r = await call('POST', { clave: CLAVE, borrarNum: '10457' }); eq(r.j.borrados, 1); eq(r.j.total, 1);
  eq((await call('GET')).j.total, 1); });

const fallos = res.filter(r => !r[0]);
res.forEach(r => console.log(r[0] ? '✓' : '✗', r[1], r[2] || ''));
console.log(fallos.length ? `\n${fallos.length} prueba(s) fallaron` : `\nTodas las pruebas pasaron (${res.length})`);
if (fallos.length) process.exit(1);
