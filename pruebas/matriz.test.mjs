// DICKA · Pruebas internas de la base compartida de la matriz (netlify/functions/matriz.mjs)
// Corre antes de publicar: si alguna falla, Netlify NO despliega el cambio.
// Uso: node pruebas/matriz.test.mjs   (usa un almacén en memoria y una clave de prueba; no toca la base real)
import handler, { deps } from '../netlify/functions/matriz.mjs';

function memStore() { const m = new Map();
  return { async get(k, o) { if (!m.has(k)) return null; const v = m.get(k); return o && o.type === 'json' ? JSON.parse(v) : v; },
           async setJSON(k, v) { m.set(k, JSON.stringify(v)); }, async set(k, v) { m.set(k, String(v)); } }; }
const CLAVE = 'clave-de-prueba';
let store; const fresh = () => { store = memStore(); deps.getStore = () => store; deps.env = () => ({ ADMIN_MATRIZ_KEY: CLAVE }); };
const URL0 = 'https://ejemplo.netlify.app/.netlify/functions/matriz';
// En GET la clave va en la cabecera x-dicka-clave (por omisión, la de prueba); pasar cabecera = '' para consultar sin clave
const call = async (method, body, raw, cabecera = CLAVE) => { const r = await handler(new Request(URL0, { method, headers: Object.assign({ 'content-type': 'application/json' }, method === 'GET' && cabecera ? { 'x-dicka-clave': cabecera } : {}), body: raw !== undefined ? raw : (body ? JSON.stringify(body) : undefined) })); return { status: r.status, j: await r.json() }; };
const F = (o = {}) => Object.assign({ STATUS: 'ACTIVO', '# EMPLEADO': 1001, NOMBRE: 'PERSONA PRUEBA', PUESTO: 'MONTACARGUISTA A', SITIO: 'AGAVE 1', CUENTA: 'CUENTA X', CURSO: 'Trabajos en alturas', ESTATUS: 'VIGENTE', VENCIMIENTO: '2027-01-10T00:00:00.000Z' }, o);

const res = []; const t = async (name, fn) => { try { await fn(); res.push([true, name]); } catch (e) { res.push([false, name, e.message]); } };
const eq = (a, b, m) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${m || ''} esperado ${JSON.stringify(b)}, obtenido ${JSON.stringify(a)}`); };

await t('consulta con base vacía', async () => { fresh(); const r = await call('GET'); eq(r.status, 200); eq(r.j.count, 0); });
await t('sin clave configurada en Netlify, todo se rechaza con 503 (falla cerrado)', async () => { fresh(); deps.env = () => ({});
  eq((await call('POST', { filas: [F()] })).status, 503, 'carga');
  eq((await call('POST', { borrar: { num: '1001', curso: 'Trabajos en alturas', cuenta: 'CUENTA X' } })).status, 503, 'borrar');
  eq((await call('GET', null, undefined, '')).status, 503, 'consulta'); fresh(); });
await t('consultar el listado sin clave o con clave incorrecta → 401', async () => { fresh();
  eq((await call('GET', null, undefined, '')).status, 401, 'sin clave');
  eq((await call('GET', null, undefined, 'mala')).status, 401, 'clave mala'); });
await t('la clave del tablero (TABLERO_EJECUTIVO_CLAVE) también abre', async () => { fresh(); deps.env = () => ({ TABLERO_EJECUTIVO_CLAVE: 'clave-tablero-prueba' });
  eq((await call('GET', null, undefined, 'clave-tablero-prueba')).status, 200, 'consulta');
  eq((await call('POST', { clave: 'clave-tablero-prueba', filas: [F()] })).status, 200, 'carga'); fresh(); });
await t('con ADMIN_MATRIZ_KEY, la carga sin clave o con clave incorrecta → 401', async () => { fresh();
  eq((await call('POST', { filas: [F()] })).status, 401, 'sin clave');
  eq((await call('POST', { clave: 'mala', filas: [F()] })).status, 401, 'clave mala');
  eq((await call('GET')).j.count, 0, 'no debe guardar'); eq((await call('GET')).j.requiereClave, true); });
await t('con la clave correcta agrega los registros', async () => { fresh();
  const r = await call('POST', { clave: CLAVE, filas: [F(), F({ '# EMPLEADO': 1002, CURSO: 'Patineta eléctrica' })] });
  eq(r.j.agregados, 2); eq(r.j.actualizados, 0); eq((await call('GET')).j.count, 2); });
await t('una carga repetida actualiza en vez de duplicar', async () => { fresh();
  await call('POST', { clave: CLAVE, filas: [F({ ESTATUS: 'VIGENTE' })] });
  const r = await call('POST', { clave: CLAVE, filas: [F({ ESTATUS: 'VENCIDO' })] });
  eq(r.j.actualizados, 1); eq(r.j.agregados, 0);
  const g = await call('GET'); eq(g.j.count, 1); eq(g.j.filas[0].ESTATUS, 'VENCIDO'); });
await t('un curso nuevo se suma sin borrar el anterior', async () => { fresh();
  await call('POST', { clave: CLAVE, filas: [F()] });
  const r = await call('POST', { clave: CLAVE, filas: [F({ CURSO: 'Supervisor de seguridad' })] });
  eq(r.j.agregados, 1); eq((await call('GET')).j.count, 2); });
await t('lo que no viene en la nueva carga se conserva', async () => { fresh();
  await call('POST', { clave: CLAVE, filas: [F(), F({ '# EMPLEADO': 1002 })] });
  await call('POST', { clave: CLAVE, filas: [F({ ESTATUS: 'PROXIMO A VENCER' })] });
  const g = await call('GET'); eq(g.j.count, 2, 'debe seguir teniendo a 1002'); });
await t('mismo empleado y curso en otra cuenta es otro registro', async () => { fresh();
  await call('POST', { clave: CLAVE, filas: [F({ CUENTA: 'A' }), F({ CUENTA: 'B' })] });
  eq((await call('GET')).j.count, 2); });
await t('filas sin número de empleado se descartan', async () => { fresh();
  const r = await call('POST', { clave: CLAVE, filas: [F(), F({ '# EMPLEADO': '' }), {}] });
  eq(r.j.recibidas, 1); eq((await call('GET')).j.count, 1); });
await t('más de 20 000 filas → 413', async () => { fresh();
  const grande = Array.from({ length: 20001 }, (_, i) => F({ '# EMPLEADO': i + 1 }));
  eq((await call('POST', { clave: CLAVE, filas: grande })).status, 413); });
await t('la fecha de actualización queda guardada', async () => { fresh();
  await call('POST', { clave: CLAVE, filas: [F()] }); const g = await call('GET'); eq(typeof g.j.actualizado, 'string'); });

// CURP: nunca sale por la matriz pública (aunque la carga o la base la traigan)
await t('la CURP no se guarda ni se devuelve en la matriz pública', async () => { fresh();
  eq((await call('POST', { clave: CLAVE, filas: [F({ CURP: 'GOHF850101HDFNRR09', 'NOMBRE': 'X' })] })).status, 200);
  const filas = (await call('GET')).j.filas;
  eq(filas.length, 1, 'una fila'); eq(Object.keys(filas[0]).some(k => /curp/i.test(k)), false, 'sin columna CURP'); });

await t('borrar elimina solo el registro de esa persona y ese curso', async () => { fresh();
  await call('POST', { clave: CLAVE, filas: [F({ '# EMPLEADO': 1001, CURSO: 'Trabajos en alturas' }), F({ '# EMPLEADO': 1001, CURSO: 'Ergonomía' }), F({ '# EMPLEADO': 1002, CURSO: 'Trabajos en alturas' })] });
  const r = await call('POST', { clave: CLAVE, borrar: { num: '1001', curso: 'Trabajos en alturas', cuenta: 'CUENTA X' } });
  eq(r.status, 200); eq(r.j.borrados, 1, 'borrados');
  const g = (await call('GET')).j.filas; eq(g.length, 2, 'quedan dos'); eq(g.some(f => f['# EMPLEADO'] === 1001 && f.CURSO === 'Trabajos en alturas'), false, 'el borrado no está'); });
await t('borrar sin clave o con clave incorrecta → 401 y no borra nada', async () => { fresh();
  await call('POST', { clave: CLAVE, filas: [F()] });
  eq((await call('POST', { borrar: { num: '1001', curso: 'Trabajos en alturas', cuenta: 'CUENTA X' } })).status, 401, 'sin clave');
  eq((await call('POST', { clave: 'mala', borrar: { num: '1001', curso: 'Trabajos en alturas', cuenta: 'CUENTA X' } })).status, 401, 'clave mala');
  eq((await call('GET')).j.filas.length, 1, 'sigue ahí'); });

const fallos = res.filter(r => !r[0]);
res.forEach(r => console.log(r[0] ? '✓' : '✗', r[1], r[2] || ''));
console.log(fallos.length ? `\n${fallos.length} prueba(s) fallaron` : `\nTodas las pruebas pasaron (${res.length})`);
if (fallos.length) process.exit(1);
