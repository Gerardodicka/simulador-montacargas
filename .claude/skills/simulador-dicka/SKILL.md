---
name: simulador-dicka
description: Cómo crear y mejorar los simuladores de DICKA Play (montacargas 3D, CLAMP SAFE, Dojo de Mando, los 33 juegos del catálogo y el portal) sin romper nada. Úsala antes de agregar o cambiar un simulador, una misión, un escenario, un resumen de práctica o una prueba, y para saber cómo probar, publicar y qué datos nunca deben salir del dispositivo.
---

# Simulador DICKA · guía de trabajo

Sitio estático (HTML + JavaScript + Three.js) publicado en Netlify. No hay compilación: lo que está en el repositorio es lo que se publica.

## Reglas de diseño (del usuario, obligatorias)

1. **Todo simulador es 3D o usa los avatares existentes.** Nada nuevo en 2D; si tocas uno 2D, conviértelo.
2. **Objetivo claro**: la persona debe saber qué hacer en los primeros segundos (tarjeta de misión, pregunta o paso visible).
3. **Letra legible**: texto de lectura ≥ 13 px (resúmenes y paneles 13–16 px), botones táctiles ≥ 44 px de alto, buen contraste.
4. **Funciona en celular (390 px) y escritorio (1280 px)**, sin desplazamiento horizontal.
5. **Español de México**, frases cortas y concretas (los usuarios son operadores; muchos leen poco: hay botón «🔊 Escuchar»).

## Mapa del proyecto

| Ruta | Qué es |
|---|---|
| `index.html` | Portal (catálogo de juegos, Mis indicadores, insignias, rutas por puesto) |
| `juegos/simulador-montacarga.html` | Simulador de montacargas 3D. Versión visible en `const SIM_BUILD = '… · vXX.Y Nombre'` |
| `juegos/turno-seguro-3d.html` | CLAMP SAFE (detección de actos y condiciones inseguras) + práctica con clamp. Tiene su propio `SIM_BUILD` |
| `juegos/comun/almacen-comun.js` | Código compartido del almacén 3D: inspección pre-operativa, faltas, resumen de práctica, repaso. Lo usan montacargas, CLAMP SAFE, Dojo y Construyendo Líderes |
| `juegos/comun/three-libs.js`, `juegos/js/three.min.js` | Three.js y utilidades (no editar) |
| `juegos/js/mejor.js` | Récord personal y «🔊 Escuchar mi resultado» de los 33 juegos (`dkMejor`) |
| `juegos/dojo-de-mando.html`, `juegos/js/dicka-avatar.js`, `juegos/comun/avatares.js` | Dojo de Mando y avatares (otra sesión suele trabajarlos: toca solo lo mínimo) |
| `netlify/functions/*.mjs` | Funciones del servidor (IA, voz, base compartida). Las claves viven solo en variables de Netlify |
| `pruebas/validar.js` | Suite principal (Playwright + Chromium): sintaxis, carga de las 44 páginas, simulador, juegos |
| `pruebas/dojo-ia.test.mjs`, `pruebas/matriz.test.mjs`, `pruebas/db.test.mjs` | Pruebas de funciones del servidor |
| `docs/mejoras.md` | Cola de mejoras (⬜ 🔨 ✅) y bitácora de ciclos con el resultado de las pruebas |

## Cómo agregar una mejora

1. Anótala en la **Cola** de `docs/mejoras.md` (número siguiente, simulador, inspiración, qué hace, beneficio, 🔨).
2. Prefiere cambios pequeños y aditivos. Comenta en el código con el número: `/* #184 … */`.
3. Si el cambio va en `almacen-comun.js`, recuerda que afecta a 4 páginas: revisa todas.
4. Datos del usuario: solo `localStorage` del dispositivo (`dicka_practicas`, `dicka_inspecciones`, `dicka_console_results`, `dicka_perfil`). Filtra siempre por la persona (`currentUser.num` o nombre) cuando muestres historial.
5. Sube la versión visible (`SIM_BUILD`) de cada página que cambies; el usuario la usa para confirmar que el navegador cargó lo nuevo.

## Proceso de testeo (todo, antes de publicar)

1. `node pruebas/dojo-ia.test.mjs` y `node pruebas/validar.js` al **100 %** (la suite tarda ~50–60 min; córrela en segundo plano con un límite de 60 min).
2. **Al menos una prueba nueva** en `pruebas/validar.js` para la mejora (las del simulador van dentro del `p.evaluate` de la sección «3 · Simulador»; las de CLAMP SAFE en el bloque de `turno-seguro-3d`).
3. Regresión: que las pruebas vecinas sigan pasando (corre el bloque solo con un script temporal en `pruebas/_parteNNN.js` y bórralo después).
4. **0 errores de consola** (la suite ya vigila las 44 páginas al cargar; revisa también el flujo nuevo).
5. **Capturas Playwright a 1280 y 390 px** del cambio, y míralas.
6. **Privacidad**: confirma que nada nuevo sale del dispositivo.
7. Fila en la **bitácora** de `docs/mejoras.md` con el resultado de las pruebas; marca la mejora ✅.

### Trampas conocidas

- Para probar el simulador por script: activa `#simulatorScreen` y llama `initSimulator()`; sin eso `scene` no existe. CLAMP SAFE se arranca con `csStart()`.
- Oculta `#regScreen` y los paneles `.brief.open`, `#ctrlCheck`, `#checklist` antes de una captura del resumen.
- **No corras dos suites a la vez ni `pkill chrom` mientras corre una**: cierra el navegador de la suite y las pruebas fallan sin motivo.
- Un `// comentario` en una línea larga comenta todo lo que sigue en esa línea: usa `/* … */` en código de una sola línea.
- Al abrir con `file://`, las llamadas a `/.netlify/functions/…` fallan en consola; la prueba de consola ya las ignora. En el sitio publicado funcionan.
- Las prácticas guardan su resultado en `dicka_practicas` *después* de `onPracticeSummary()`: el historial que lees ahí no incluye la práctica actual.
- Funciones de pruebas que cambian datos (`finishPractice`, `finishChecklist`) deben restaurar `localStorage` y `currentUser` al terminar.

- Desde `file://` los avatares GLB (peatones, operarios) casi nunca alcanzan a cargar: la suite marca esas pruebas como «omitido». Para verlos, sirve el sitio con `python3 -m http.server 8188 --bind 127.0.0.1` y abre `http://127.0.0.1:8188/juegos/…`; en este entorno tardan ~70 s en aparecer (espera con un ciclo de `waitForTimeout`, no con `waitForFunction`).

## Otras skills y herramientas del proyecto

| Nombre | Para qué | Cuándo |
|---|---|---|
| `game-engine` | Guía de juegos web 3D (ciclo de juego, física, controles, WebGL) | Física, colisiones, controles, rendimiento, pérdida de contexto 3D |
| `improve-animations` / `review-animations` | Auditar y revisar la animación de la interfaz (easing, duración, accesibilidad) | Paneles, avisos, botones y transiciones CSS; no para avatares 3D |
| `freecad-scripts` | Programar FreeCAD | Solo para preparar piezas 3D fuera del sitio (requiere FreeCAD) |
| MCP `three-live` (en `.mcp.json`) | Revisar, renderizar, simular y exportar escenas Three.js a GLB/USDZ | Antes de meter un modelo o escena nueva; no uses su enlace público con contenido de la empresa |

| `publicar-dicka` | Orden exacto para publicar (main, pruebas, SIM_BUILD, bitácora, PR, Netlify) | Cada vez que publiques |
| `avatar-dicka` | Elenco de 16 personajes, personalidades, voces y reglas de avatares | Antes de tocar avatares o personajes |
| `juez-aaa` | Revisión visual a ciegas con rúbrica y criterios de aprobación | Trabajos AAA por elementos |

Esta skill manda sobre las demás en reglas de diseño, pruebas y privacidad.

## Publicar

- Rama de trabajo, commit con el número de mejora, push, PR a `main` y merge solo con la suite al 100 %.
- Antes del merge, trae `main` (otras sesiones también publican) y vuelve a correr las pruebas de lo que haya cambiado.
- No modifiques ramas ni PRs de otras personas.

## Privacidad y seguridad (no negociable)

- **Nunca pidas claves en el chat.** `ANTHROPIC_API_KEY`, `ELEVENLABS_API_KEY` y demás se configuran solo en Netlify.
- Los PDF psicométricos y la base de empleados se leen **solo en el navegador**: nunca se suben ni se guardan en el repositorio.
- `dicka_perfil` y todo el avance quedan **solo en el dispositivo**.
- El audio del micrófono **nunca sale del navegador**.
- Si encuentras un cambio que envía datos personales al servidor, no lo amplíes: avísale al usuario.
