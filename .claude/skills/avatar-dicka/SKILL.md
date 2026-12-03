---
name: avatar-dicka
description: Elenco, personalidades, voces y reglas de los avatares 3D de DICKA Play (Ricardo, Ana y los 16 personajes de operación, gerencia, oficina y peatones) y cómo probarlos con modelos reales. Úsala antes de tocar juegos/comun/avatares.js, juegos/js/dicka-avatar.js, el Dojo de Mando, Construyendo Líderes, el Tablero del Gerente o los operarios/peatones del montacargas, y en cualquier mejora de rostro, mirada, habla, gestos, movimiento, ropa o voz.
---

# Avatares DICKA

## Reglas que nunca se rompen (regresiones ya corregidas)

1. **Ricardo conserva sus brazos** (no ocultar ni encoger huesos de brazo; no doblar el torso al hablar).
2. **Casco tipo Ricardo con calcomanía DICKA en todos los de operación** (`absHelmet` en `avatares.js`, #208/#209).
3. **Movimientos de captura (mocap) solo en los peatones del montacargas.** Los personajes que conversan usan animación procedural.
4. Nada de manchas en ojos o nariz (mapa normal con canal verde correcto), ni brazos en T.
5. Privacidad: el audio del micrófono nunca sale del navegador; claves de voz (ElevenLabs) solo en variables de Netlify.

## Elenco (un nombre fijo por modelo)

Los escenarios pueden darle otro nombre y otra personalidad a un cuerpo (p. ej. Arturo en «Desacuerdo con otro jefe de turno»);
la del escenario manda sobre la base.

| Modelo (`juegos/assets/models/`) | Nombre | Rol | Personalidad | Voz |
|---|---|---|---|---|
| operario | **Ricardo** | Supervisor nocturno | Seguro, orgulloso, algo arrogante: erguido, brazos cruzados, sonrisa de lado | Grave-media, firme, rápida |
| operaria | **Ana** | Auxiliar de almacén | Tímida, cumplida: hombros cerrados, mira al piso al empezar | Suave, aguda, baja, pausada |
| operario2 | **Toño** | Montacarguista | Bromista: gestos amplios, ríe, cejas expresivas | Cálida, animada |
| operario3 | **Luis** | Surtidor | Callado, metódico: quieto, asiente despacio | Grave, pausada, casi monótona |
| operaria2 | **Paty** | Montacarguista | Directa, competitiva: manos en la cintura, señala | Firme, rápida |
| operaria3 | **Karla** | Inventarios | Detallista, nerviosa: inquieta, parpadea más | Aguda, en ráfagas |
| gerente-chaleco / gerente-sentado | **Raúl** | Director / gerente | Exigente y justo: pausas, mano en la barbilla | Muy grave, lenta |
| oficina_hombre | **Jorge** | Jefe de operaciones | Apresurado: mira el reloj, gestos cortos | Media, rápida |
| oficina_hombre2 | **Mario** | Finanzas y compras | Escéptico: ceja levantada, ladea la cabeza | Media, seca, con pausas |
| oficina_hombre3 | **Diego** | Auditoría | Formal y frío: rígido, gestos mínimos | Neutra, uniforme |
| oficina_mujer | **Laura** | Talento y Cultura | Empática: se inclina, asiente, manos abiertas | Cálida, suave |
| oficina_mujer2 | **Mariana** | Ejecutiva del cliente | Persuasiva: sonrisa, palmas elegantes | Clara, sonriente |
| oficina_mujer3 | **Sandra** | Jefa de inventarios | Firme, organizada: golpecitos, cuenta con los dedos | Firme, medio-grave |
| trabajador-transpaleta | **Pedro** | Peatón (mocap) | Distraído: cruza sin voltear (reto de atención) | Frases cortas ocasionales |
| trabajadora-portapapeles | **Rosa** | Peatón (mocap) | Precavida: se detiene y voltea antes de cruzar | Frases cortas |
| trabajador-construccion | **Joel** | Peatón (mocap) | Tranquilo: paso lento, se detiene | Frases cortas |

`operario_lod` es la versión ligera para operarios lejanos, no un personaje.

**Perfil de personalidad**: cada personaje debe leer sus valores (postura, amplitud de gesto, ritmo de habla, frecuencia de parpadeo,
tipo de sonrisa, estilo de caminar, tono y velocidad de voz) de un solo lugar, para que cada mejora se exprese distinto en cada uno.
La personalidad debe reconocerse sin leer el diálogo; la voz, con los ojos cerrados.

## Lo que ya existe (no lo dupliques; mejóralo)

Labios con la voz (#213) · mirada social (#214) · manos vivas (#215) · parpadeo por textura (#217) · asentir al escuchar (#218) ·
visemas A/E/I/O/U/M (#219) · gestos al ritmo de la voz (#220) · microexpresiones de reacción (#221) · mirada en reposo (#222) ·
rostro según el ánimo (#210) · voz con emoción (#198–208) · contacto visual con el montacargas (#188) · voz ElevenLabs opcional (#159).
Busca el número en `docs/mejoras.md` y en el código (`/* #NNN … */`) antes de cambiar algo.

## Cómo probar con avatares reales

- Desde `file://` los GLB casi nunca cargan: sirve el sitio con `python3 -m http.server 8188 --bind 127.0.0.1` y abre `http://127.0.0.1:8188/juegos/dojo-de-mando.html`.
- En código de página usa `typeof AV !== 'undefined'`, no `window.AV`.
- El Dojo arranca una cinemática ~300 ms después de iniciar: espera a que exista `CINE` y llama `endIncident()`; espera a que desaparezca `.cine` antes de la captura.
- Chromium de pruebas usa render por software (muy lento): da tiempo a que carguen los modelos y no corras dos navegadores pesados a la vez.
- Capturas a 1280 y 390 px: de cerca del rostro y de cuerpo completo, de Ricardo y Ana, y de al menos un personaje de oficina y un peatón si tu cambio los toca.
- Prueba nueva en `pruebas/validar.js` que mida el efecto (p. ej. apertura de boca con volumen, ángulo de mirada, ritmo de parpadeo) y que no rompa las reglas de arriba.

Publica con la skill `publicar-dicka`; si es un trabajo por elementos con revisión a ciegas, usa `juez-aaa`.
