// DICKA · Pruebas del resumen LAPZO (netlify/functions/lapzo-actualizar-background.mjs) con respuestas simuladas según la documentación de la API
// Uso: node pruebas/lapzo-api.test.mjs   (no llama a LAPZO real; no toca la base)
import { construirResumen, clasificar, deps } from '../netlify/functions/lapzo-actualizar-background.mjs';

const res = []; const t = async (name, fn) => { try { await fn(); res.push([true, name]); } catch (e) { res.push([false, name, e.message]); } };
const eq = (a, b, m) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${m || ''} esperado ${JSON.stringify(b)}, obtenido ${JSON.stringify(a)}`); };

const fakeFetch = (rutas) => async (url, opts) => {
  if (!opts.headers || opts.headers['api-key'] !== 'CLAVE-PRUEBA') return new Response('{}', { status: 403 });
  const path = url.replace('https://api.lapzo.mx/api/v1', '');
  const base = path.split('?')[0];
  const pag = new URL('http://x' + path).searchParams.get('page') || '1';
  const body = rutas[base] ? rutas[base](Number(pag)) : null;
  if (!body) return new Response('{}', { status: 404 });
  return new Response(JSON.stringify(body), { status: 200 });
};

const PROPS = { properties: [{ field: 'sitio', label: 'SITIO' }, { field: 'cedis', label: 'CEDIS' }, { field: 'cuenta', label: 'CUENTA' }] };
const USUARIOS = { data: [
  { id: 'u1', custom_properties: { sitio: 'AGAVE 1', cedis: 'AGAVE', cuenta: 'UNILEVER' } },
  { id: 'u2', custom_properties: { sitio: 'CELAYA', cedis: 'CELAYA', cuenta: 'WHIRLPOOL' } }],
  pagination: { pages: 1, page: 1 } };
const PROGRESO = { data: [
  { user_id: 'u1', user_name: 'NO SALE', courses: [{ name: 'Reach', status: 'APPROVED' }, { name: 'Alturas', status: 'IN_PROGRESS' }] },
  { user_id: 'u2', user_name: 'NO SALE', courses: [{ name: 'Reach', status: 'ACCREDITED' }, { name: 'Alturas', status: 'INACTIVE' }] }],
  pagination: { pages: 1, page: 1 } };

await t('clasifica los estatus de LAPZO', async () => {
  eq(clasificar('APPROVED'), 'aprobado'); eq(clasificar('ACCREDITED'), 'aprobado');
  eq(clasificar('INACTIVE'), 'sin'); eq(clasificar('IN_PROGRESS'), 'progreso'); eq(clasificar('PENDING_SCORE'), 'progreso'); });

await t('construye totales, sitios y CEDIS sin nombres de personas', async () => {
  deps.fetch = fakeFetch({ '/platform/properties': () => PROPS, '/users': () => USUARIOS, '/user-lms-progress/courses': () => PROGRESO });
  const r = await construirResumen('CLAVE-PRUEBA');
  eq(r.totales.inscripciones, 4, 'inscripciones'); eq(r.totales.aprobados, 2, 'aprobados'); eq(r.totales.pct, 50, 'pct');
  eq(r.totales.pendientes, 2, 'pendientes');
  eq(r.porSitio['AGAVE 1'].aprobado, 1, 'sitio agave'); eq(r.porSitio['CELAYA'].aprobado, 1, 'sitio celaya');
  eq(r.porCedis['AGAVE'].inscripciones, 2, 'cedis');
  eq(r.porCurso['Reach'].pct, 100, 'curso reach');
  if (JSON.stringify(r).includes('NO SALE')) throw new Error('se filtró un nombre de persona');
});

await t('sin clave válida, LAPZO rechaza y no se guarda resumen', async () => {
  deps.fetch = fakeFetch({ '/platform/properties': () => PROPS });
  let error = null; try { await construirResumen('MALA'); } catch (e) { error = e.message; }
  if (!error || !error.includes('403')) throw new Error('debía fallar con 403, obtuvo ' + error); });

const fallos = res.filter(r => !r[0]);
res.forEach(r => console.log(r[0] ? 'PASA ' : 'FALLA', r[1], r[2] || ''));
console.log(fallos.length ? `\n${fallos.length} prueba(s) fallaron` : `\nTodas las pruebas pasaron (${res.length})`);
if (fallos.length) process.exit(1);
