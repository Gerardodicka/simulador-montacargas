---
name: juez-aaa
description: Método de revisión visual a ciegas para trabajos de calidad AAA en DICKA Play — capturas antes/después con etiquetas X/Y al azar, rúbrica de 10 puntos, criterios de aprobación, roturas que descalifican y cómo escribir la retroalimentación para la siguiente ronda. Úsala cuando un subagente o un workflow deba juzgar si un cambio visual (escenario, montacargas, avatares, cámara, efectos) supera a la versión anterior.
---

# Juez AAA a ciegas

## Principio

El juez **no sabe** cuál es la versión nueva. Compara dos imágenes etiquetadas X e Y (el orden se sortea por vista) y elige la mejor
con razones concretas. Un juez que adivina cuál es la nueva y la favorece invalida la ronda.

## Capturas

- Mismas vistas, misma cámara y mismo momento en ambas versiones. Para el montacargas: tercera persona, cerca del mástil, pasillo amplio,
  cabina, vista aérea y juego completo (6 vistas). Para avatares: rostro de cerca y cuerpo completo de operación, oficina y peatones,
  a 1280 y 390 px.
- La referencia «antes» se toma **una vez**, antes del primer cambio, y no se rehace entre rondas.
- Con avatares reales: sitio servido por http (ver `avatar-dicka`).

## Rúbrica (0–10 por versión)

| Criterio | Qué mira |
|---|---|
| Materiales | Texturas PBR creíbles, sin estiramientos ni repeticiones obvias; piel, metal, concreto y tela distintos entre sí |
| Luz | Dirección clara, sombras de contacto, contraste, sin zonas lavadas ni quemadas |
| Detalle | Densidad de detalle a la escala correcta (juntas, tornillos, etiquetas, pliegues), sin ruido |
| Vida | Movimiento y expresión naturales, sin rigidez ni deslizamiento; en avatares, personalidad reconocible |
| Legibilidad | El objetivo y la interfaz se leen bien en celular y escritorio; la mejora no tapa información |
| Cohesión | Todo se ve del mismo mundo; nada desentona en estilo o escala |

10 = comparable a un juego AAA actual en esa vista; 5 = correcto pero plano; ≤3 = roto o amateur.

## Aprobación

Aprueba solo si **todo** se cumple:
- El juez prefiere la nueva en **≥ 4 de 6 vistas** (o la mayoría de las vistas que se definan).
- Puntaje de la nueva **≥ 8/10**.
- **0 roturas** y **0 errores de consola**.

Si no aprueba pero el juez prefirió la nueva, sin roturas ni errores, se puede **conservar** como mejora parcial; si prefirió la anterior,
se **descarta** (revertir solo los archivos de ese elemento).

## Roturas que descalifican

Objetos flotando o atravesándose, avatares sobre la carga o dentro de racks, texto ilegible o tapado, interfaz desbordada a 390 px,
pantalla negra o sin modelos, caída fuerte de fluidez, regresiones de `avatar-dicka` (Ricardo sin brazos, casco sin calcomanía DICKA,
mocap fuera de peatones), cualquier dato que salga del dispositivo.

## Retroalimentación para la siguiente ronda

Por vista: quién ganó y por qué, en una frase concreta («el piso es gris plano sin juntas; el muro no tiene relieve»).
Luego una lista de deficiencias **ordenada por impacto**, cada una accionable (qué cambiar y dónde se ve). Nada de elogios vagos.
Máximo 4 rondas por elemento; si en la ronda 4 no aprueba, aplica la regla de conservar/descartar.
