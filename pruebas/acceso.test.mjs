// DICKA · Pruebas internas de la contraseña del tablero ejecutivo (netlify/functions/acceso.mjs)
import handler, { deps } from '../netlify/functions/acceso.mjs';
const URL0 = 'https://ejemplo.netlify.app/.netlify/functions/acceso';
const call = async (method, body, env) => { deps.env = () => env; const r = await handler(new Request(URL0, { method, headers: { 'content-type': 'application/json' }, body: body ? JSON.stringify(body) : undefined })); return { status: r.status, j: await r.json() }; };
const res = []; const t = async (name, fn) => { try { await fn(); res.push([true, name]); } catch (e) { res.push([false, name, e.message]); } };
const eq = (a, b, m) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${m || ''} esperado ${JSON.stringify(b)}, obtenido ${JSON.stringify(a)}`); };
await t('la clave correcta entra', async () => { const r = await call('POST', { clave: 'clave-de-prueba' }, { ADMIN_MATRIZ_KEY: 'clave-de-prueba' }); eq(r.status, 200); eq(r.j.ok, true); });
await t('una clave incorrecta no entra', async () => { const r = await call('POST', { clave: 'otra' }, { ADMIN_MATRIZ_KEY: 'clave-de-prueba' }); eq(r.status, 401); eq(r.j.ok, false); });
await t('sin clave configurada no deja entrar', async () => { const r = await call('POST', { clave: 'clave-de-prueba' }, {}); eq(r.status, 503); });
await t('con TABLERO_EJECUTIVO_CLAVE, esa clave abre y la de administrador no', async () => { const env = { TABLERO_EJECUTIVO_CLAVE: 'clave-tablero-prueba', ADMIN_MATRIZ_KEY: 'clave-admin-prueba' }; eq((await call('POST', { clave: 'clave-tablero-prueba' }, env)).status, 200); eq((await call('POST', { clave: 'clave-admin-prueba' }, env)).status, 401); });
await t('solo acepta POST', async () => { const r = await call('GET', null, { ADMIN_MATRIZ_KEY: 'clave-de-prueba' }); eq(r.status, 405); });
const fallos = res.filter(r => !r[0]);
res.forEach(r => console.log(r[0] ? '✓' : '✗', r[1], r[2] || ''));
console.log(fallos.length ? `\n${fallos.length} prueba(s) fallaron` : `\nTodas las pruebas pasaron (${res.length})`);
if (fallos.length) process.exit(1);
