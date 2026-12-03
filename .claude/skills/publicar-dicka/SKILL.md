---
name: publicar-dicka
description: Pasos exactos para publicar un cambio de DICKA Play en producción (Netlify) sin olvidos — integrar main, correr Dojo IA y validar al 100 %, subir SIM_BUILD y el ?v=, fila en la bitácora, commit con trailers, PR y merge con gh api REST, reiniciar la rama y verificar el deploy. Úsala cada vez que vayas a publicar, al final de un ciclo de mejoras o de un elemento AAA aprobado.
---

# Publicar un cambio de DICKA Play

Producción se publica sola desde `main` en Netlify. Publicar = llegar a `main` con todo al 100 %.
Las reglas de diseño, pruebas y privacidad de `simulador-dicka` siguen mandando; esta skill es el orden de los pasos.

## 0 · Antes de empezar

- ¿Hay otra suite o un workflow trabajando en el mismo árbol? Si sí, **no publiques desde ahí**: usa un worktree aparte
  (`git worktree add -B <rama>-fix /home/user/wt-fix origin/main`) y empuja con `git push origin HEAD:<rama>`.
- Rama de trabajo: la que indique la sesión (p. ej. `claude/kind-galileo-avsi3o`). Nunca empujes a `main` directo ni a ramas ajenas.

## 1 · Integrar main

```bash
git fetch origin main && git merge --no-edit origin/main
```
Conflictos típicos: `SIM_BUILD` (quédate con la versión mayor y súbela una más) y líneas largas de una sola línea en `dojo-de-mando.html`
(toma la de main y vuelve a aplicar solo tu cambio). Tras resolver, vuelve a correr las pruebas de lo que tocaste.

## 2 · Versión visible

- `const SIM_BUILD = 'AAAA.MM.DD · vXX.Y Nombre corto'` en **cada** página que cambió (`simulador-montacarga.html`, `turno-seguro-3d.html`…).
- Si cambiaste `juegos/comun/avatares.js` (u otro JS compartido), sube su `?v=` en **todas** las páginas que lo cargan:
  `grep -rl "avatares.js?v=" juegos/ index.html`.

## 3 · Pruebas (en segundo plano, una suite a la vez)

```bash
node pruebas/dojo-ia.test.mjs && node pruebas/validar.js > /tmp/val.log 2>&1
```
- Meta: **100 %** y al menos una prueba nueva para el cambio.
- Fallas conocidas por tiempos con la máquina cargada (#155/#167 reintentos del Dojo, «Ver ejemplo» de kitting, cierre del navegador en validar.js:507):
  solo se aceptan si **pasan aisladas** y en código anterior fallaban igual. Documenta eso en la bitácora; nunca desactives una prueba.
- Capturas Playwright a 1280 y 390 px del cambio (con avatares reales: sirve por http, ver `avatar-dicka`) y **míralas**. 0 errores de consola.

## 4 · Bitácora

Fila nueva en `docs/mejoras.md` (número siguiente):
`| AAAA-MM-DD HH:MM UTC | N | Qué cambió (y si fue petición del usuario) | Dojo IA 20/20 · validar X/X · prueba nueva #N · capturas 1280/390 · 0 errores · privacidad OK | ✅ |`

## 5 · Commit, PR y merge (solo gh api REST; `gh pr` no funciona)

```bash
git commit -m "#N Título corto" -m "Co-Authored-By: …" -m "Claude-Session: …"   # trailers que indique la sesión
git push -u origin <rama>
N=$(gh api repos/Gerardodicka/simulador-montacargas/pulls -f title="#N …" -f head=<rama> -f base=main -F body=@pr.md --jq .number)
gh api -X PUT repos/Gerardodicka/simulador-montacargas/pulls/$N/merge -f merge_method=merge
git fetch origin main && git push -f origin origin/main:<rama>      # reiniciar la rama desde main
```
El cuerpo del PR termina con las líneas de atribución que indique la sesión. Merge **solo** con todo al 100 %.

## 6 · Verificar producción

- Netlify (siteId `c3d40660-1127-4bfd-a45a-c70d1e9f4011`): el deploy actual debe tener `commit_ref` = el merge y estado `ready`.
- Abre el sitio y confirma el `SIM_BUILD` nuevo.
- Avisa al usuario en español: qué cambió, resultado de pruebas y enlace al PR.

## Nunca

- Publicar con pruebas en rojo, saltarse o desactivar pruebas, o empujar commits vacíos para relanzar CI.
- Hacer commit de PDFs psicométricos, bases de empleados, claves o datos de `localStorage`.
- Tocar ramas o PRs de otras personas (p. ej. ERNESTROD29).
