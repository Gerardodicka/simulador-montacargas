// Avatares 3D DICKA compartidos (simulador de montacargas, Dojo de Mando): carga de modelos Mixamo, uniforme, casco, guantes, botas, gafete y poses procedurales.
// ================== NIVEL C · AVATAR glTF RIGGEADO (opcional) ==================
// Si existe assets/models/operario.glb (Mixamo, con clips walk/idle y opcionalmente wave/sit), los peatones lo usan.
// Si no está disponible, se mantiene el avatar procedural v5. El modelo se carga una vez y se clona por personaje (SkeletonUtils).
const GLTF_SEAT = { y: 0.83, z: -1.45 };   // posición del modelo realista sentado respecto al equipo (pies a la altura del piso de la cabina)
// ================== CALIDAD GRÁFICA ==================
// Auto detecta GPU integrada o móvil → Media. Alta: PC con tarjeta dedicada. Baja: laptops lentas.
const QUALITY_PRESETS = { alta: { dpr: 1.0, shadow: 1536, hiDist: 18, shadows: true, label: 'Alta' }, media: { dpr: 0.85, shadow: 1024, hiDist: 8, shadows: true, label: 'Media' }, baja: { dpr: 0.7, shadow: 768, hiDist: 0, shadows: false, label: 'Baja' } };
function detectQuality() { try { const c = document.createElement('canvas'); const gl = c.getContext('webgl'); const ext = gl && gl.getExtension('WEBGL_debug_renderer_info'); const r = ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : ''; if (/Mali|Adreno|Apple GPU|PowerVR/i.test(r) || /Android|iPhone|iPad/i.test(navigator.userAgent)) return 'baja'; if (/Intel|UHD|Iris|HD Graphics/i.test(r)) return 'media'; } catch (e) {} return 'alta'; }
const QUALITY = { mode: localStorage.getItem('dicka_quality') || 'auto' }; QUALITY.preset = QUALITY_PRESETS[QUALITY.mode === 'auto' ? detectQuality() : QUALITY.mode] || QUALITY_PRESETS.media;
// Resolución adaptativa (solo modo Auto): mide el tiempo por cuadro cada 2 s; si va lento baja la resolución hasta 60 %,
// si sigue lento baja un preset (Alta → Media → Baja); si sobra margen la recupera poco a poco.
const QADAPT = { t: 0, n: 0, acc: 0, scale: 1 };
function qualityAdapt() {
    if (QUALITY.mode !== 'auto' || typeof renderer === 'undefined' || !renderer || (XR.active && renderer.xr.isPresenting) || (typeof MVR !== 'undefined' && MVR.on)) return;
    const now = performance.now(), dt = now - QADAPT.t; QADAPT.t = now; if (dt > 250) return;   // pestaña oculta o pausa: no cuenta
    QADAPT.acc += dt; QADAPT.n++; if (QADAPT.acc < 2000) return;
    const ms = QADAPT.acc / QADAPT.n; QADAPT.acc = 0; QADAPT.n = 0;
    if (ms > 30 && QADAPT.scale <= 0.6 && QUALITY.preset !== QUALITY_PRESETS.baja) {
        QUALITY.preset = QUALITY.preset === QUALITY_PRESETS.alta ? QUALITY_PRESETS.media : QUALITY_PRESETS.baja; applyQuality();
        toast('🎚️ Rendimiento bajo: calidad Auto · ' + QUALITY.preset.label); return;
    }
    let sc = QADAPT.scale; if (ms > 24) sc = Math.max(0.6, sc - 0.1); else if (ms < 18) sc = Math.min(1, sc + 0.05);
    if (sc !== QADAPT.scale) { QADAPT.scale = sc; renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, QUALITY.preset.dpr) * sc); }
}
function applyQuality() { const q = QUALITY.preset; if (typeof renderer !== 'undefined' && renderer) { QADAPT.scale = 1; renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, q.dpr)); renderer.shadowMap.enabled = q.shadows; if (window.sunLight) { window.sunLight.castShadow = q.shadows; window.sunLight.shadow.mapSize.set(q.shadow, q.shadow); if (window.sunLight.shadow.map) { window.sunLight.shadow.map.dispose(); window.sunLight.shadow.map = null; } } window.dispatchEvent(new Event('resize')); } const lbl = document.getElementById('qualityLbl'); if (lbl) lbl.textContent = (QUALITY.mode === 'auto' ? 'Auto · ' : '') + q.label; }
function setQuality(m) { QUALITY.mode = m; localStorage.setItem('dicka_quality', m); QUALITY.preset = QUALITY_PRESETS[m === 'auto' ? detectQuality() : m] || QUALITY_PRESETS.media; applyQuality(); toast('🎚️ Calidad gráfica: ' + ((QUALITY.mode === 'auto' ? 'Auto · ' : '') + QUALITY.preset.label)); }
const GLTF_LOD = { gltf: null, tried: false };
// ====== Chaleco DICKA: recolorea el chaleco naranja de la textura del operario a azul DICKA (#1769AA) y estampa el logotipo blanco ======
// La zona del chaleco en el atlas (Operador_DICKA_BaseColor) ocupa la esquina inferior izquierda; sólo se cambian píxeles naranja (las cintas reflejantes se conservan).
const VEST_UV = { x0: 0.0, x1: 0.47, y0: 0.66, y1: 1.0 }, VEST_LOGOS = [[0.232, 0.765, 0.13], [0.232, 0.93, 0.15]];   // [u, v, ancho] en fracción del atlas
let SKIN_IMG = null;
// Guantes de trabajo amarillos (NOM-017-STPS-2008) pintados sobre la malla de la mano: siguen dedos y muñeca porque usan los pesos de los huesos
// Casco ABS (NOM-115-STPS): plástico amarillo brillante con granulado, raspones y calcomanía DICKA al frente (proyectada, no depende de las UV del modelo)

// Puño elástico 3D en la muñeca: tubo tejido amarillo acanalado con orilla negra, que sobresale de la mano (da borde real al guante)
let CUFF_MAT = null, GLOVE_UNIT = 1;   // GLOVE_UNIT: unidades del modelo por metro (operaria.glb viene en cm)
function gloveCuffs(mesh) { if (!CUFF_MAT) { const c = document.createElement('canvas'); c.width = 128; c.height = 64; const g = c.getContext('2d'); for (let x = 0; x < 128; x += 4) { g.fillStyle = x % 8 ? '#e2ad16' : '#b9870c'; g.fillRect(x, 0, 4, 64); } for (let i = 0; i < 300; i++) { g.fillStyle = `rgba(255,240,180,${Math.random() * .25})`; g.fillRect(Math.random() * 128, Math.random() * 64, 1.5, 1.5); }
        g.fillStyle = '#111'; g.fillRect(0, 56, 128, 8); const t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding; t.wrapS = THREE.RepeatWrapping; t.repeat.set(3, 1); CUFF_MAT = new THREE.MeshStandardMaterial({ map: t, roughness: .95, side: THREE.DoubleSide }); }
    mesh.updateMatrixWorld(true); const U = GLOVE_UNIT; mesh.skeleton.bones.forEach(b => { if (!/(Left|Right)Hand$/.test(b.name) || b.getObjectByName('gloveCuff')) return; const ws = new THREE.Vector3(); b.getWorldScale(ws); ws.divideScalar(U);
        const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.041, 0.039, 0.065, 20, 1, true), CUFF_MAT); cuff.name = 'gloveCuff'; cuff.scale.set(1 / ws.x, 1 / ws.y, (1 / ws.z) * 0.78); cuff.position.y = -0.012 / ws.y; cuff.castShadow = false; b.add(cuff);
        const rim = new THREE.Mesh(new THREE.TorusGeometry(0.04, 0.004, 6, 20), new THREE.MeshStandardMaterial({ color: 0x111111, roughness: .9 })); rim.rotation.x = Math.PI / 2; rim.position.y = -0.0325; cuff.add(rim); }); }
function workGloves(scene) { scene.traverse(o => { if (!o.isSkinnedMesh || !o.skeleton || !o.geometry.attributes.skinIndex || o.geometry.attributes.aGlove) return;
        const B = o.skeleton.bones, si = o.geometry.attributes.skinIndex, sw = o.geometry.attributes.skinWeight, n = si.count;
        const W = re => { const hb = B.map(b => re.test(b.name) ? 1 : 0); const a = new Float32Array(n); for (let i = 0; i < n; i++) a[i] = hb[si.getX(i)] * sw.getX(i) + hb[si.getY(i)] * sw.getY(i) + hb[si.getZ(i)] * sw.getZ(i) + hb[si.getW(i)] * sw.getW(i); return a; };
        if (!B.some(b => /Hand/i.test(b.name))) return; const gw = W(/Hand/i);
        let mx = 0; for (let i = 0; i < n; i++) if (gw[i] > mx) mx = gw[i]; const m = o.material; if (mx < 0.5 || !m || Array.isArray(m) || !m.map) return;   // solo la malla que contiene las manos (con textura); el casco y otras piezas no se tocan
        const tip = W(/Hand(Thumb|Index|Middle|Ring|Pinky)[34]$/i), kn = W(/Hand(Index|Middle|Ring|Pinky)1$/i);   // puntas de dedos y nudillos (refuerzos negros)
        o.geometry.setAttribute('aGlove', new THREE.BufferAttribute(gw, 1)); gloveCuffs(o); o.geometry.setAttribute('aTip', new THREE.BufferAttribute(tip, 1)); o.geometry.setAttribute('aKn', new THREE.BufferAttribute(kn, 1)); if (m.userData.glove) return; m.userData.glove = true; const prev = m.onBeforeCompile;
        // Guante tipo mecánico (referencia "gription"): dorso sintético amarillo, palma negra con puntos de silicón, puntas y nudillos negros, puño negro con ajuste y ribete amarillo
        m.onBeforeCompile = (sh, r) => { if (prev) prev(sh, r); sh.vertexShader = 'attribute float aGlove;\nattribute float aTip;\nattribute float aKn;\nvarying float vGlove;\nvarying float vPalm;\nvarying float vTip;\nvarying float vKn;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n transformed += normalize(objectNormal) * smoothstep(0.003, 0.05, aGlove) * ' + (0.0045 * GLOVE_UNIT).toFixed(5) + ';   // grosor del tejido: el guante queda por encima de la piel\n vGlove = aGlove; vTip = aTip; vKn = aKn; vPalm = smoothstep(-0.1, -0.5, normalize(objectNormal).y);');
            sh.fragmentShader = 'varying float vGlove;\nvarying float vPalm;\nvarying float vTip;\nvarying float vKn;\n' + sh.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
            float gk = smoothstep(0.003, 0.03, vGlove); if (gk > 0.0) {
              // Guante tejido amarillo (referencia DICKA): punto de algodón jaspeado, palma con chevrones de PVC negro, puño acanalado con orilla negra
              vec2 gu = vUv * vec2(1500.0, 2600.0); float rib = abs(sin(gu.x)); float loopv = abs(sin(gu.y + (sin(gu.x * 0.5) > 0.0 ? 1.57 : 0.0))); float knit = 0.70 + 0.30 * rib * (0.55 + 0.45 * loopv); knit = mix(knit, 0.86, smoothstep(0.6, 2.0, max(fwidth(gu.x), fwidth(gu.y))));   /* #228 sin ruido de submuestreo (puntos) cuando el tejido es más fino que un píxel */
              float hz = fract(sin(dot(floor(vUv * vec2(260.0, 90.0)), vec2(12.9898, 78.233))) * 43758.5453);   // jaspeado del hilo
              vec3 blue = mix(vec3(0.78, 0.55, 0.03), vec3(0.95, 0.72, 0.08), hz) * knit;   // hilo amarillo jaspeado
              vec2 cv = vUv * vec2(520.0, 340.0); vec2 cc = fract(cv) - 0.5; float vy = abs(cc.x) * 0.9 - cc.y * 0.9;   // chevrón en "Y": dos brazos y un tallo
              float arms = (1.0 - smoothstep(0.06, 0.11, abs(vy - 0.05))) * step(abs(cc.x), 0.42); float stem = (1.0 - smoothstep(0.05, 0.09, abs(cc.x))) * step(cc.y, 0.0) * step(-0.38, cc.y);
              float pvc = clamp(arms + stem, 0.0, 1.0) * vPalm * smoothstep(0.3, 0.55, vGlove + vTip) * (1.0 - .75 * smoothstep(.18, .5, max(fwidth(cv.x), fwidth(cv.y))));   /* #228 chevrones lejanos: tono medio en vez de puntos negros sueltos */
              vec3 col = mix(blue, vec3(0.03, 0.03, 0.035), pvc);
              float cuffRib = 1.0 - smoothstep(0.16, 0.3, vGlove); col *= mix(1.0, 0.85 + 0.15 * abs(sin(vUv.x * 2600.0)), cuffRib);   // puño acanalado
              float edge = 1.0 - smoothstep(0.012, 0.045, vGlove); col = mix(col, vec3(0.04, 0.04, 0.05), edge);   // orilla negra (overlock)
              diffuseColor.rgb = mix(diffuseColor.rgb, col, gk); }`).replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = mix(roughnessFactor, 0.95, smoothstep(0.003, 0.03, vGlove));'); };
        { const pk = m.customProgramCacheKey; m.customProgramCacheKey = () => (pk ? pk.call(m) : '') + '-glove'; } m.needsUpdate = true; }); }

function loadOperarioLod() { if (GLTF_LOD.tried || !THREE.GLTFLoader) return; GLTF_LOD.tried = true; const urls = GLTF_AVATAR.urls.map(u => u.replace('operario.glb', 'operario_lod.glb')); const tryUrl = i => { if (i >= urls.length) return; new THREE.GLTFLoader().load(urls[i], g => { hardHat(g.scene); workGloves(g.scene); dickaVest(g.scene); GLTF_LOD.gltf = g; console.log('[SIM] Avatar glTF ligero cargado'); }, undefined, () => tryUrl(i + 1)); }; tryUrl(0); }
const GLTF_AVATAR = { url: 'assets/models/operario.glb', urls: ['assets/models/operario.glb', 'juegos/assets/models/operario.glb', '/juegos/assets/models/operario.glb', '/assets/models/operario.glb'], gltf: null, tried: false, clips: {}, scale: 1, ok: false };
function loadOperarioModel() { return new Promise(res => { if (GLTF_AVATAR.tried || !THREE.GLTFLoader) { res(GLTF_AVATAR.ok); return; } GLTF_AVATAR.tried = true; if (location.protocol === 'file:' && !/\/juegos\//.test(location.pathname)) { res(false); return; }
    const tryUrl = (i) => { if (i >= GLTF_AVATAR.urls.length) { console.info('[SIM] Sin operario.glb en ninguna ruta: se usa el avatar procedural v5'); res(false); return; } new THREE.GLTFLoader().load(GLTF_AVATAR.urls[i], g => onLoad0(g), undefined, () => tryUrl(i + 1)); };
    loadOperarioLod();
    const onLoad0 = g => { hardHat(g.scene); workGloves(g.scene); dickaVest(g.scene).then(() => onLoad(g)); };
    const onLoad = g => { GLTF_AVATAR.gltf = g; g.scene.updateMatrixWorld(true); let h = 0; let headB = null, footB = null; g.scene.traverse(o => { if (o.isBone) { if (/Head$/i.test(o.name) && !/End/i.test(o.name)) headB = o; if (/(LeftFoot|RightFoot|LeftToeBase)$/i.test(o.name) && !footB) footB = o; } }); if (headB) { const hp = new THREE.Vector3(); headB.getWorldPosition(hp); const fp = new THREE.Vector3(); if (footB) footB.getWorldPosition(fp); h = (hp.y - Math.min(fp.y, 0)) + 0.13; }   // altura por huesos: la caja de un SkinnedMesh no considera la escala de la armadura
        if (!(h > 0.2)) { const box = new THREE.Box3().setFromObject(g.scene); h = box.max.y - box.min.y || 1.8; } GLTF_AVATAR.scale = 1.74 / h; { let sc = 1; g.scene.traverse(o => { if (o.isSkinnedMesh && sc === 1) { const v = new THREE.Vector3(); o.getWorldScale(v); sc = v.x || 1; } }); GLTF_AVATAR.rigScale = sc / GLTF_AVATAR.scale; }
        g.animations.forEach(c => { const n = c.name.toLowerCase(); if (/walk/.test(n)) GLTF_AVATAR.clips.walk = c; else if (/idle|stand/.test(n)) GLTF_AVATAR.clips.idle = c; else if (/wave/.test(n)) GLTF_AVATAR.clips.wave = c; else if (/sit|seat|driv/.test(n)) GLTF_AVATAR.clips.sit = c; });
        if (!GLTF_AVATAR.clips.walk && !GLTF_AVATAR.clips.sit && g.animations.length) GLTF_AVATAR.clips.sit = g.animations[0];   // un solo clip sin nombre reconocible → se asume pose de conducción (operador a bordo)
        GLTF_AVATAR.ok = g.animations.length > 0 || g.scene.children.length > 0; console.log('[SIM] Avatar glTF cargado:', Object.keys(GLTF_AVATAR.clips), 'altura', h.toFixed(2)); if (GLTF_AVATAR.ok && typeof forklift !== 'undefined' && forklift) { try { buildPlayerOperator(); const jg = forklift.getObjectByName('cabinJoystick'); if (jg) jg.userData.snapped = true; } catch (e) { console.warn('[SIM] operador glTF:', e.message); } } res(GLTF_AVATAR.ok); };
    tryUrl(0); }); }
// ====== Equipo de protección y detalles del operario DICKA: gafete con logotipo y radio ======
// Las piezas se anclan a los huesos (siguen la animación). Se calculan en espacio del avatar (frente = +Z) y se convierten al espacio local del hueso.
const GEAR = {};

function addAvatarGear(root) { const M = gearMats(); root.updateMatrixWorld(true); const find = re => { let b = null; root.traverse(o => { if (!b && o.isBone && re.test(o.name)) b = o; }); return b; };
    const head = find(/Head$/), chest = find(/Spine2$/), hips = find(/Hips$/) || find(/Spine$/); if (!head || !chest) return;
    const rootQ = new THREE.Quaternion(); root.getWorldQuaternion(rootQ);
    const attach = (bone, mesh, off, rx) => { const bp = new THREE.Vector3(); bone.getWorldPosition(bp);   // el clon está en el origen sin padre: espacio mundo = espacio del avatar en metros
        mesh.position.copy(bone.worldToLocal(new THREE.Vector3(bp.x + off[0], bp.y + off[1], bp.z + off[2])));
        const bq = new THREE.Quaternion(); bone.getWorldQuaternion(bq); mesh.quaternion.copy(bq.invert().multiply(rootQ)); if (rx) mesh.rotateX(rx);
        const ws = new THREE.Vector3(); bone.getWorldScale(ws); mesh.scale.setScalar(1 / ws.x); mesh.castShadow = false; bone.add(mesh); };
    attach(chest, new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.082, 0.004), M.badge), [0.075, -0.03, 0.165]);   // gafete al pecho
    if (hips) attach(hips, new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.11, 0.03), M.radio), [-0.17, 0.02, 0.03]);       // radio en la cintura
    let modelBoots = false; root.traverse(o => { if (o.isMesh && /Boots/i.test(o.name)) { modelBoots = true; if (!o.userData.safety) { o.userData.safety = true; const m = o.material.clone(); m.onBeforeCompile = o.material.onBeforeCompile; m.customProgramCacheKey = o.material.customProgramCacheKey; m.skinning = true; m.color = new THREE.Color(0x1c1a18); m.roughness = 0.6; o.material = m; } } });   // operario: sus botas de trabajo pasan a piel negra
    if (!modelBoots) safetyBoots(root, find, attach); else safetyBoots(root, find, attach, true);
}
// Botas de seguridad con casquillo (NOM-113-STPS-2009): piel negra, caña alta, suela antiderrapante y puntera reforzada; van montadas en los huesos de pie y espinilla
const BOOT_MATS = {};
function safetyBoots(root, find, attach, capOnly) { if (!BOOT_MATS.leather) { BOOT_MATS.leather = new THREE.MeshStandardMaterial({ color: 0x060504, roughness: .7, metalness: .05 }); BOOT_MATS.sole = new THREE.MeshStandardMaterial({ color: 0x0c0c0c, roughness: .95 }); BOOT_MATS.cap = new THREE.MeshStandardMaterial({ color: 0x14110e, roughness: .38, metalness: .1 }); BOOT_MATS.welt = new THREE.MeshStandardMaterial({ color: 0xc9a227, roughness: .7 }); BOOT_MATS.lace = new THREE.MeshStandardMaterial({ color: 0x2a2a2a, roughness: .8 }); }
    ['Left', 'Right'].forEach(sd => { const foot = find(new RegExp(sd + 'Foot$')), toe = find(new RegExp(sd + 'ToeBase$')), shin = find(new RegExp(sd + 'Leg$')); if (!foot || !toe) return;
        const a = foot.getWorldPosition(new THREE.Vector3()), t = toe.getWorldPosition(new THREE.Vector3()); const fwd = t.clone().sub(a); fwd.y = 0; const reach = fwd.length(); if (reach < 0.03) return; fwd.normalize();
        const tip = t.clone().addScaledVector(fwd, reach * 0.55), heel = a.clone().addScaledVector(fwd, -0.035); const len = tip.clone().sub(heel).length(), mid = tip.clone().add(heel).multiplyScalar(0.5); const yaw = Math.atan2(fwd.x, fwd.z);
        const put = (geo, mat, p, rx) => { const m = new THREE.Mesh(geo, mat); attach(foot, m, [p.x - a.x, p.y - a.y, p.z - a.z]); m.rotateY(yaw); if (rx) m.rotateX(rx); m.name = 'safetyBoot'; return m; };
        const sh = Math.max(0.06, a.y * 0.95);
        if (capOnly) { const cap = put(new THREE.SphereGeometry(0.056, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), BOOT_MATS.cap, new THREE.Vector3(tip.x - fwd.x * 0.06, 0.03, tip.z - fwd.z * 0.06)); cap.scale.multiply(new THREE.Vector3(1.0, 0.8, 1.2)); return; }   // casquillo sobre la bota del modelo
        put(new THREE.BoxGeometry(0.098, 0.026, len), BOOT_MATS.sole, new THREE.Vector3(mid.x, 0.015, mid.z));                       // suela antiderrapante
                        const cap = put(new THREE.SphereGeometry(0.05, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), BOOT_MATS.cap, new THREE.Vector3(tip.x - fwd.x * 0.045, 0.026, tip.z - fwd.z * 0.045)); cap.scale.multiply(new THREE.Vector3(0.98, 0.95, 1.1));   // casquillo de acero
        if (shin) { const c = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.052, 0.15, 14), BOOT_MATS.leather); c.name = 'safetyBoot'; attach(shin, c, [a.x - shin.getWorldPosition(new THREE.Vector3()).x, a.y + 0.07 - shin.getWorldPosition(new THREE.Vector3()).y, a.z - shin.getWorldPosition(new THREE.Vector3()).z]);
            const collar = new THREE.Mesh(new THREE.TorusGeometry(0.055, 0.01, 8, 18), BOOT_MATS.leather); collar.name = 'safetyBoot'; attach(shin, collar, [a.x - shin.getWorldPosition(new THREE.Vector3()).x, a.y + 0.145 - shin.getWorldPosition(new THREE.Vector3()).y, a.z - shin.getWorldPosition(new THREE.Vector3()).z], Math.PI / 2); } });   // caña alta acolchada
}
// ====== Operarias (assets/models/operaria.glb · Mixamo Ch02): uniforme DICKA pintado por huesos sobre su ropa ======
// pantalón de mezclilla en piernas (cubre short y piel), camisa azul marino en brazos/torso, chaleco azul con bandas reflejantes, casco ABS y guantes
const GLTF_FEM = { gltf: null, scale: 1, rigScale: 1, tried: false };
// modelos adicionales (Mixamo) para que el personal no se vea igual: mismo proceso y uniforme que la operaria
// operaria3.glb (191 mallas por persona) queda fuera del personal hasta optimizarla: frenaba el simulador
const GLTF_EXTRA = [{ file: 'operario2.glb', fem: false }, { file: 'operario3.glb', fem: false }, { file: 'operaria2.glb', fem: true }].map(x => Object.assign({ gltf: null, scale: 1, rigScale: 1, tried: false }, x));
const GLTF_CHOFER = Object.assign({ gltf: null, scale: 1, rigScale: 1, tried: false }, { file: 'operario2.glb', fem: false, estilo: 'chofer' });   /* #193 chofer de tráiler: chaleco naranja, camisa azul marino, gorra roja */
function loadExtraAvatars() { return Promise.all([...GLTF_EXTRA, GLTF_CHOFER].map(T => loadOperaria(T).catch(() => false))); }
/* Ricardo (operario.glb) dado de baja en la página que pone window.SIN_RICARDO: su cuerpo no se usa para el personal; va Toño (operario2) o Luis (operario3) */
function avSinRicardo() { return typeof window !== 'undefined' && !!window.SIN_RICARDO; }
function avSustitutoRicardo() { if (!avSinRicardo()) return null; return GLTF_EXTRA.find(T => T.gltf && T.file === 'operario2.glb') || GLTF_EXTRA.find(T => T.gltf && T.fem === false) || null; }
function pickAvatar(fem, rol) { if (rol === 'chofer' && GLTF_CHOFER.gltf) return makeFemAvatar(GLTF_CHOFER); const pool = GLTF_EXTRA.filter(T => T.gltf && T.fem === !!fem); if (fem && GLTF_FEM.gltf) pool.push(GLTF_FEM); if (!fem && !(avSinRicardo() && pool.length)) pool.push(null); const T = pool[Math.floor(Math.random() * pool.length)]; return T ? makeFemAvatar(T) : makeGLTFAvatar(false, false); }
function loadOperaria(T = GLTF_FEM) { if (T.tried || !THREE.GLTFLoader) return Promise.resolve(false); T.tried = true; const file = T.file || 'operaria.glb';
    return new Promise(res => { const urls = GLTF_AVATAR.urls.map(u => u.replace('operario.glb', file)); const tryUrl = i => { if (i >= urls.length) { res(false); return; }
        new THREE.GLTFLoader().load(urls[i], g => { try { g.scene.traverse(o => { if (o.isBone) o.name = o.name.replace(/^mixamorig\d*:?/, '').replace(/_\d+$/, ''); });
            { let main = null; g.scene.traverse(o => { if (o.isSkinnedMesh && /Body/.test(o.name)) main = o; }); if (!main) g.scene.traverse(o => { if (o.isSkinnedMesh && (!main || o.skeleton.bones.length > main.skeleton.bones.length)) main = o; }); const by = {}; main.skeleton.bones.forEach(b => by[b.name] = b); const keep = new Set(main.skeleton.bones);   // un solo esqueleto: el FBX trae una copia por malla
              const PAR = { Spine2: 'Spine1', Neck: 'Spine2', Head: 'Neck', HeadTop_End: 'Head', LeftShoulder: 'Spine2', RightShoulder: 'Spine2', LeftArm: 'LeftShoulder', RightArm: 'RightShoulder', LeftUpLeg: 'Hips', RightUpLeg: 'Hips', LeftLeg: 'LeftUpLeg', RightLeg: 'RightUpLeg', LeftFoot: 'LeftLeg', RightFoot: 'RightLeg', LeftToeBase: 'LeftFoot', RightToeBase: 'RightFoot', LeftToe_End: 'LeftToeBase', RightToe_End: 'RightToeBase' };
              g.scene.updateMatrixWorld(true); main.skeleton.bones.forEach(b => { if (b.parent && b.parent.isBone) return; const pn = PAR[b.name]; if (pn && by[pn]) by[pn].attach(b); });   // reconectar huesos que quedaron colgando de copias del FBX (pies, cuello, hombros)
              g.scene.traverse(o => { if (o.isSkinnedMesh && o !== main) o.bind(new THREE.Skeleton(o.skeleton.bones.map(b => by[b.name] || b), o.skeleton.boneInverses), o.bindMatrix); });
              const orphans = []; g.scene.traverse(o => { if (o.isBone && !keep.has(o) && !(o.parent && o.parent.isBone)) orphans.push(o); }); orphans.forEach(o => o.parent.remove(o)); }
            g.scene.updateMatrixWorld(true); let hb = null, fb = null; g.scene.traverse(o => { if (o.isBone) { if (/Head$/.test(o.name)) hb = o; if (/LeftFoot$/.test(o.name)) fb = o; } });
            const hp = new THREE.Vector3(), fp = new THREE.Vector3(); hb.getWorldPosition(hp); fb.getWorldPosition(fp); const unit = (hp.y - Math.min(fp.y, 0)) / 1.55;   // unidades por metro (cabeza a 1.55 m)
            T.scale = 1 / unit * (T.fem === false ? 1.03 : 0.97); if (!T.ownOutfit) { femaleOutfit(g.scene, unit, T.estilo); GLOVE_UNIT = unit; workGloves(g.scene); GLOVE_UNIT = 1; }   // ownOutfit: el modelo ya trae uniforme, casco y guantes
            let sc = 1, hb0 = null; g.scene.traverse(o => { if (o.isBone && /Hips$/.test(o.name) && !hb0) hb0 = o; }); if (hb0) { const v = new THREE.Vector3(); hb0.getWorldScale(v); sc = v.x || 1; } else g.scene.traverse(o => { if (o.isSkinnedMesh && sc === 1) { const v = new THREE.Vector3(); o.getWorldScale(v); sc = v.x || 1; } }); T.rigScale = sc / T.scale; /* escala del esqueleto desde la cadera: algunas mallas traen escala propia en su nodo */ T.gltf = g; console.log('[SIM] modelo cargado:', file); res(true); } catch (e) { console.warn('[SIM] operaria:', e.message); res(false); } }, undefined, () => tryUrl(i + 1)); }; tryUrl(0); }); }
function femaleOutfit(scene, U, estilo) { const CH = estilo === 'chofer'; const C = h => new THREE.Color(h).convertSRGBToLinear(); let headBone = null;
    scene.traverse(o => { if (o.isBone && /Head$/.test(o.name)) headBone = o; if (!o.isSkinnedMesh || !o.material || /Hair|Eyelash/i.test(o.name)) return;
        const B = o.skeleton.bones, si = o.geometry.attributes.skinIndex, sw = o.geometry.attributes.skinWeight, n = si.count;
        const W = re => { const hb = B.map(b => re.test(b.name) ? 1 : 0); const a = new Float32Array(n); for (let i = 0; i < n; i++) a[i] = hb[si.getX(i)] * sw.getX(i) + hb[si.getY(i)] * sw.getY(i) + hb[si.getZ(i)] * sw.getZ(i) + hb[si.getW(i)] * sw.getW(i); return a; };
        const leg = W(/(UpLeg|Leg)$/), foot = W(/(Foot|Toe)/), torso = W(/(Spine|Spine1|Spine2|Hips|Neck|Shoulder)$/), arm = W(/(Arm|ForeArm)$/);
        o.geometry.setAttribute('aLeg', new THREE.BufferAttribute(leg, 1)); o.geometry.setAttribute('aFoot', new THREE.BufferAttribute(foot, 1)); o.geometry.setAttribute('aTorso', new THREE.BufferAttribute(torso, 1)); o.geometry.setAttribute('aArm', new THREE.BufferAttribute(arm, 1));
        const isBody = /Body/i.test(o.name), isShoe = /Sneaker|Sock|Shoe/i.test(o.name); const m = o.material.clone(); o.material = m; const prev = m.onBeforeCompile;
        m.onBeforeCompile = (sh, r) => { if (prev) prev(sh, r); sh.vertexShader = 'attribute float aLeg;\nattribute float aFoot;\nattribute float aTorso;\nattribute float aArm;\nvarying float vLeg;\nvarying float vFoot;\nvarying float vTorso;\nvarying float vArm;\nvarying vec3 vOP;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
                vLeg = aLeg; vFoot = aFoot; vTorso = aTorso; vArm = aArm; vOP = position / ${U.toFixed(4)}; ${isBody ? 'transformed += normalize(objectNormal) * aLeg * (1.0 - aFoot) * ' + (0.006 * U).toFixed(4) + ';' : ''}`);
            sh.fragmentShader = '#define CHOFER ' + (CH ? 'true' : 'false') + '\nvarying float vLeg;\nvarying float vFoot;\nvarying float vTorso;\nvarying float vArm;\nvarying vec3 vOP;\n' + sh.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
                ${isShoe ? 'diffuseColor.rgb = mix(vec3(0.012, 0.010, 0.009), vec3(0.04, 0.035, 0.03), diffuseColor.r) * (CHOFER ? 0.45 : 1.0);   /* botas café (chofer: negras) */' : `
                float n1 = fract(sin(dot(floor(vUv * 900.0), vec2(12.9898, 78.233))) * 43758.5453); float twill = 0.85 + 0.15 * abs(sin((vUv.x + vUv.y) * 1800.0));
                vec3 denim = (CHOFER ? vec3(0.045, 0.047, 0.052) : vec3(0.07, 0.12, 0.24)) * twill * (0.9 + 0.2 * n1); vec3 shirt = (CHOFER ? vec3(0.012, 0.02, 0.07) : vec3(0.05, 0.08, 0.18)) * (0.9 + 0.15 * n1);
                float legM = smoothstep(0.25, 0.5, vLeg) * (1.0 - smoothstep(0.3, 0.6, vFoot)); diffuseColor.rgb = mix(diffuseColor.rgb, denim, legM);   // pantalón
                ${isBody ? '' : `diffuseColor.rgb = mix(diffuseColor.rgb, shirt, smoothstep(0.3, 0.6, vArm + vTorso) * (1.0 - legM));   // camisa
                float vest = smoothstep(0.35, 0.6, vTorso) * step(0.95, vOP.y) * step(vOP.y, 1.47); vec3 vc = (CHOFER ? vec3(0.95, 0.22, 0.012) : vec3(0.007, 0.05, 0.19)) * (0.88 + 0.2 * n1);   // mismo azul DICKA que el chaleco de los operarios
                float band = (1.0 - smoothstep(0.012, 0.02, abs(vOP.y - 1.06))) + (1.0 - smoothstep(0.012, 0.02, abs(vOP.y - 1.16))) + (1.0 - smoothstep(0.012, 0.02, abs(abs(vOP.x) - 0.075))) * step(1.16, vOP.y);
                vc = mix(vc, CHOFER ? vec3(0.62, 0.64, 0.66) : vec3(0.85, 0.95, 0.25), clamp(band, 0.0, 1.0)); diffuseColor.rgb = mix(diffuseColor.rgb, vc, vest);   // chaleco DICKA con bandas reflejantes`}`}`); };
        m.customProgramCacheKey = () => 'fem-' + (CH ? 'ch-' : '') + o.name; });
    absHelmet(scene, headBone, U, CH); }
let DK_STICK = null;
function dickaSticker() { if (!DK_STICK) { const c = document.createElement('canvas'); c.width = 256; c.height = 112; const g = c.getContext('2d'); g.fillStyle = '#1D2586'; g.beginPath(); g.roundRect ? g.roundRect(4, 4, 248, 104, 18) : g.rect(4, 4, 248, 104); g.fill(); g.strokeStyle = '#fff'; g.lineWidth = 6; g.stroke(); g.fillStyle = '#fff'; g.font = '900 64px Arial'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('DICKA', 128, 60);
        const t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding; t.anisotropy = 4; DK_STICK = new THREE.MeshStandardMaterial({ map: t, roughness: .5, polygonOffset: true, polygonOffsetFactor: -2, alphaTest: .5 }); }   /* #229 r2 las esquinas fuera de la placa redondeada son transparentes (antes salían como recortes negros) */
    const m = new THREE.Mesh(new THREE.PlaneGeometry(0.085, 0.037), DK_STICK); m.name = 'dickaSticker'; m.position.set(0, 0.052, 0.112); m.rotation.x = -0.42; return m; }
let CASCO_R = null;
function cascoRicardoMat(P) { if (CASCO_R) return CASCO_R;   /* mismo material y calcomanía que el casco del modelo de Ricardo (hardHat), proyectada en el domo */
    const c = document.createElement('canvas'); c.width = c.height = 512; const g = c.getContext('2d'); g.fillStyle = '#f2c200'; g.fillRect(0, 0, 512, 512);
    const id = g.getImageData(0, 0, 512, 512); for (let i = 0; i < id.data.length; i += 4) { const v = (Math.random() - .5) * 16; id.data[i] += v; id.data[i + 1] += v; id.data[i + 2] += v * .4; } g.putImageData(id, 0, 0);
    for (let i = 0; i < 70; i++) { g.strokeStyle = `rgba(${Math.random() < .6 ? '255,250,225' : '120,90,20'},${0.15 + Math.random() * 0.3})`; g.lineWidth = .6 + Math.random() * 1.6; g.beginPath(); const x = Math.random() * 512, y = Math.random() * 512, a = Math.random() * 6.3, l = 6 + Math.random() * 40; g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke(); }
    const tex = new THREE.CanvasTexture(c); tex.encoding = THREE.sRGBEncoding;
    const lc = document.createElement('canvas'); lc.width = 256; lc.height = 128; const l = lc.getContext('2d'); l.fillStyle = '#011131'; l.beginPath(); l.roundRect ? l.roundRect(4, 14, 248, 100, 18) : l.rect(4, 14, 248, 100); l.fill(); l.fillStyle = '#fff'; l.font = '900 56px Arial Black, Arial'; l.textAlign = 'center'; l.fillText('DICKA', 128, 78); l.font = '700 18px Arial'; l.fillText('LOGISTICS', 128, 102);
    const logo = new THREE.CanvasTexture(lc); logo.encoding = THREE.sRGBEncoding;
    const m = new P({ map: tex, bumpMap: tex, bumpScale: 0.0015, roughness: 0.38, clearcoat: 0.7, clearcoatRoughness: 0.25, envMapIntensity: 1.1 }); m.userData.abs = true; m.name = 'cascoRicardo';
    m.onBeforeCompile = sh => { sh.uniforms.uLogo = { value: logo }; sh.vertexShader = 'varying vec3 vHP;\nvarying vec3 vHN;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vHP = position; vHN = normal;');
        sh.fragmentShader = 'uniform sampler2D uLogo;\nvarying vec3 vHP;\nvarying vec3 vHN;\n' + sh.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
        vec2 lu = vec2((vHP.x + 0.06) / 0.12, (vHP.y - 0.022) / 0.06); if (vHN.z > 0.3 && vHP.z > 0.0 && lu.x > 0.0 && lu.x < 1.0 && lu.y > 0.0 && lu.y < 1.0) { vec4 lc = texture2D(uLogo, lu); diffuseColor.rgb = mix(diffuseColor.rgb, lc.rgb, lc.a); }`); };
    m.customProgramCacheKey = () => 'casco-ricardo'; CASCO_R = m; return m; }
function absHelmet(scene, headBone, U, CH) { const C = h => new THREE.Color(h).convertSRGBToLinear();   /* #208 casco ABS amarillo con ala (el mismo para operarias, operarios y Ricardo) */
    if (headBone) { const ws = new THREE.Vector3(); headBone.getWorldScale(ws); const k = U / ws.x; const P = THREE.MeshPhysicalMaterial || THREE.MeshStandardMaterial; const hm = CH ? new THREE.MeshStandardMaterial({ color: C(0xc62828), roughness: .85 }) : cascoRicardoMat(P);   /* casco igual al de Ricardo: ABS con granulado y raspones, calcomanía DICKA LOGISTICS curva */   // casco ABS (chofer: gorra roja de tela)
        const hat = new THREE.Group(); hat.name = 'femHelmet'; const dome = new THREE.Mesh(new THREE.SphereGeometry(0.118, 24, 14, 0, Math.PI * 2, 0, Math.PI / 2), hm); dome.scale.set(1, 0.85, 1.12); hat.add(dome);
        const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.135, 0.012, 24), hm); brim.scale.z = 1.15; /* #208 igual al casco de Ricardo: sin ala ancha, visera corta y calcomanía DICKA al frente */ const peak = new THREE.Mesh(new THREE.SphereGeometry(0.09, 16, 6, 0, Math.PI * 2, 0, Math.PI / 2), hm); peak.scale.set(1.05, 0.12, 0.9); peak.position.set(0, 0, 0.12); if (CH) { dome.scale.set(1.04, 0.8, 1.12); peak.scale.set(1.0, 0.07, 1.25); peak.position.set(0, 0.004, 0.15); } else { dome.scale.set(1.05, 1.0, 1.12); const rim = new THREE.Mesh(new THREE.TorusGeometry(0.124, 0.007, 8, 32), hm); rim.rotation.x = Math.PI / 2; rim.scale.set(1, 1.067, 1); rim.position.y = 0.003; hat.add(rim); } if (CH) hat.add(peak);   /* casco de Ricardo: domo con borde corrido, sin visera */   /* #193 gorra: copa baja y visera larga */
        if (false) for (let r = -1; r <= 1; r++) { const rib = new THREE.Mesh(new THREE.TorusGeometry(0.117, 0.006, 6, 20, Math.PI), hm); rib.position.x = r * 0.035; rib.rotation.y = Math.PI / 2; rib.scale.set(1, 0.85, 1.12); hat.add(rib); }
        hat.scale.setScalar(k); hat.position.set(0, 0.165 * k, 0.0);
        // ajuste por modelo: se apoya en la coronilla (HeadTop_End) y queda derecho aunque el hueso de la cabeza venga inclinado en la pose de enlace
        scene.updateMatrixWorld(true); let top = null; headBone.traverse(b => { if (!top && b.isBone && /HeadTop/.test(b.name)) top = b; });
        if (top) { const tp = headBone.worldToLocal(top.getWorldPosition(new THREE.Vector3())); const up = tp.clone().normalize(); const len = tp.length(); hat.position.copy(up.multiplyScalar(len - (CH ? 0.085 : 0.105) * k)); }   /* el casco asienta bajo, hasta la frente, como el de Ricardo */
        const hq = headBone.getWorldQuaternion(new THREE.Quaternion()), rq = scene.getWorldQuaternion(new THREE.Quaternion()); hat.quaternion.copy(hq.invert().multiply(rq));
        headBone.add(hat); } }
function makeGLTFAvatar(low, fem) { if (fem && GLTF_FEM.gltf) return makeFemAvatar();
    const src = (low && GLTF_LOD.gltf) ? GLTF_LOD.gltf.scene : GLTF_AVATAR.gltf.scene; const clone = THREE.SkeletonUtils.clone(src); clone.scale.setScalar(GLTF_AVATAR.scale); clone.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; o.frustumCulled = true; if (o.geometry) { o.geometry.computeBoundingSphere(); const bs = o.geometry.boundingSphere; const sc = GLTF_AVATAR.rigScale || 1; bs.center.set(0, 0.9 / sc, 0); bs.radius = 1.4 / sc; } if (o.material) { o.material.side = THREE.FrontSide; if (o.material.map) o.material.map.encoding = THREE.sRGBEncoding; if (o.material.transparent) { o.material.alphaTest = 0.5; o.material.transparent = false; o.material.depthWrite = true; } } } });
    const mixer = new THREE.AnimationMixer(clone); const acts = {}; const clipsSrc = (low && GLTF_LOD.gltf) ? { sit: GLTF_LOD.gltf.animations[0] } : GLTF_AVATAR.clips; Object.entries(clipsSrc).forEach(([k, c]) => { if (c) acts[k] = mixer.clipAction(c); }); if (acts.idle) acts.idle.play(); else if (acts.walk) acts.walk.play(); try { if (!low) addAvatarGear(clone); else clone.traverse(o => { if (o.isMesh && /Boots/i.test(o.name)) { const m = o.material.clone(); m.skinning = true; m.color = new THREE.Color(0x262422); o.material = m; } }); } catch (e) { console.warn('[SIM] EPP avatar:', e.message); } dkRostroAAA(clone);   /* #228 piel, ojos y cabello */ return { obj: clone, mixer, acts, current: acts.idle ? 'idle' : (acts.walk ? 'walk' : null), modelo: (low && GLTF_LOD.gltf) ? 'operario_lod' : 'operario' }; }   /* #229 modelo → perfil de expresión */

function makeFemAvatar(T = GLTF_FEM) { const _u = T.rigScale && T.rigScale < 10 ? T.rigScale / 100 : 1; const clone = THREE.SkeletonUtils.clone(T.gltf.scene); clone.scale.setScalar(T.scale); clone.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; o.frustumCulled = false; if (o.material) { o.material.side = THREE.FrontSide; if (o.material.map) o.material.map.encoding = THREE.sRGBEncoding; if (o.material.transparent) { o.material.alphaTest = 0.5; o.material.transparent = false; o.material.depthWrite = true; } } } });
    const mixer = new THREE.AnimationMixer(clone); try { addAvatarGear(clone); } catch (e) {} dkRostroAAA(clone);   /* #228 piel, ojos y cabello */ return { uScale: _u, obj: clone, mixer, acts: {}, current: null, fem: T.fem !== false, extra: true, mixamo: true, modelo: T.file || 'operaria.glb' }; }
// ---- Marcha procedural sobre el esqueleto del modelo realista (cuando el GLB no trae clip Walk/Idle) ----
// Parte de la pose de reposo (T-pose) y aplica rotaciones locales: brazos bajados y balanceo, piernas, rodillas, pies, cadera, columna y cabeza.
const GLTF_BONES = { hips: /^(Driving|Hips|Pelvis)$/i, spine: /^Spine$/i, spine2: /^Spine2$/i, head: /^Head$/i, lArm: /^LeftArm$/i, rArm: /^RightArm$/i, lFore: /^LeftForeArm$/i, rFore: /^RightForeArm$/i, rHand: /^RightHand$/i, lHand: /^LeftHand$/i, lUp: /^LeftUpLeg$/i, rUp: /^RightUpLeg$/i, lLeg: /^LeftLeg$/i, rLeg: /^RightLeg$/i, lFoot: /^LeftFoot$/i, rFoot: /^RightFoot$/i };
const GLTF_WALK = { legIn: 0.08, armDown: 1.56, armFwd: 0.42, elbow: 0.38, legSwing: 0.40, knee: 0.80, foot: 0.24, lean: 0.07 };   // signos ajustables según el rig

const _qa = new THREE.Quaternion(), _qp = new THREE.Quaternion(), _qw = new THREE.Quaternion(), _qr = new THREE.Quaternion(), _ax = new THREE.Vector3(), _mR = new THREE.Matrix4();
// Rotación de un hueso alrededor de ejes del MUNDO relativos al personaje (lateral = X, vertical = Y, frontal = Z), sobre su pose de reposo
function setBoneWorld(av, k, lateral = 0, vertical = 0, frontal = 0) { const bn = av.bones[k]; if (!bn) return; bn.quaternion.copy(av.rest[k]);
    if (!lateral && !vertical && !frontal) return; const parent = bn.parent; _qp.setFromRotationMatrix(_mR.extractRotation(parent.matrixWorld)); _qr.setFromRotationMatrix(_mR.extractRotation(av.obj.matrixWorld)); _qw.identity();   // extractRotation elimina la escala del rig (0.01) antes de convertir a cuaternión
    // orden: primero se baja el brazo (frontal), después el balanceo (lateral) y el giro (vertical): q = R_vert · R_lat · R_front
    if (vertical) { _ax.set(0, 1, 0).applyQuaternion(_qr); _qw.multiply(_qa.setFromAxisAngle(_ax, vertical)); } if (lateral) { _ax.set(1, 0, 0).applyQuaternion(_qr); _qw.multiply(_qa.setFromAxisAngle(_ax, lateral)); } if (frontal) { _ax.set(0, 0, 1).applyQuaternion(_qr); _qw.multiply(_qa.setFromAxisAngle(_ax, frontal)); }
    const inv = _qp.clone().invert(); const qLocal = inv.multiply(_qw).multiply(_qp); bn.quaternion.premultiply(qLocal); }
// Signos del rig: se determinan una vez probando qué sentido baja el brazo y qué sentido lleva la mano al frente
function gltfCalibrate(av) { if (av.calib) return; av.obj.updateMatrixWorld(true); const hand = av.obj.getObjectByName('LeftHand') || av.bones.lFore; if (!hand || !av.bones.lArm) { av.calib = { armL: 1, armR: -1, swing: 1 }; return; }   // rig sin brazos: valores por defecto
    const wp = new THREE.Vector3(); const yOf = () => { av.obj.updateMatrixWorld(true); hand.getWorldPosition(wp); return wp.y; };
    setBoneWorld(av, 'lArm', 0, 0, 1.2); const y1 = yOf(); setBoneWorld(av, 'lArm', 0, 0, -1.2); const y2 = yOf(); av.calib = { armL: y1 < y2 ? 1 : -1 }; av.calib.armR = -av.calib.armL;
    setBoneWorld(av, 'lArm', 0, 0, av.calib.armL * 1.25); av.obj.updateMatrixWorld(true); const fwd = new THREE.Vector3(0, 0, 1).applyQuaternion(av.obj.getWorldQuaternion(new THREE.Quaternion())); hand.getWorldPosition(wp); const z0 = wp.clone();
    setBoneWorld(av, 'lArm', 0.6, 0, av.calib.armL * 1.25); av.obj.updateMatrixWorld(true); hand.getWorldPosition(wp); av.calib.swing = wp.clone().sub(z0).dot(fwd) > 0 ? 1 : -1; setBoneWorld(av, 'lArm');
    av.calib.leg = av.calib.swing; const foot = av.obj.getObjectByName('LeftFoot'); if (foot && av.bones.lUp) { av.obj.updateMatrixWorld(true); foot.getWorldPosition(wp); const f0 = wp.clone(); setBoneWorld(av, 'lUp', 0.5, 0, 0); av.obj.updateMatrixWorld(true); foot.getWorldPosition(wp); av.calib.leg = wp.clone().sub(f0).dot(fwd) > 0 ? 1 : -1; setBoneWorld(av, 'lUp'); }
    av.calib.knee = av.calib.leg; if (foot && av.bones.lLeg) { av.obj.updateMatrixWorld(true); foot.getWorldPosition(wp); const k0 = wp.clone(); setBoneWorld(av, 'lLeg', 0.5, 0, 0); av.obj.updateMatrixWorld(true); foot.getWorldPosition(wp); av.calib.knee = wp.clone().sub(k0).dot(fwd) > 0 ? 1 : -1; setBoneWorld(av, 'lLeg'); } }   // la rodilla siempre flexiona hacia atrás   // sentido propio de las piernas (no siempre coincide con el de los brazos)
function gltfStandPose(av, armFwd = 0.95, headYaw = 0) { gltfPrepareBones(av); gltfCalibrate(av); const C = av.calib; av.obj.updateMatrixWorld(true);
    setBoneWorld(av, 'lArm', C.swing * (armFwd - 0.45), -0.08, C.armL * 1.52); setBoneWorld(av, 'rArm', C.swing * (armFwd - 0.4), 0.08, C.armR * 1.5); setBoneWorld(av, 'lFore', C.swing * 1.05, 0, C.armL * 0.05); setBoneWorld(av, 'rFore', C.swing * 1.1, 0, C.armR * 0.05);   // brazos pegados al torso y antebrazos al frente sobre los controles (antes quedaban abiertos en "A")
    setBoneWorld(av, 'head', 0, headYaw); if (av.bones.hips) av.bones.hips.position.y = av.hipsY0; }
function makeStandingOperator(low) { const sus = avSustitutoRicardo(), av = sus ? makeFemAvatar(sus) : makeGLTFAvatar(low); av.mixer.stopAllAction(); av.procedural = true; gltfPrepareBones(av); gltfStandPose(av); const op = new THREE.Group(); op.add(av.obj); const hg = new THREE.Group(); hg.name = 'opHead'; op.add(hg); op.userData.gltf = av; op.userData.standing = true; return op; }
// Mano recta y abierta: devuelve muñeca y dedos a la pose de enlace del modelo (sin el agarre de volante que deja el clip de conducción)

/* #192 movimientos de captura real (Mixamo: caminar y estar parado) sobre los esqueletos Mixamo del personal. Se mezclan con la marcha procedural;
   cabeza y cuello quedan libres para el contacto visual (#188). Si el archivo no carga (p. ej. file://), todo sigue igual que antes. */
const MOCAP = { d: null, tried: false }, MOCAP_SKIP = /^(Head|Neck)$/, _mq0 = new THREE.Quaternion(), _mq1 = new THREE.Quaternion(), _mqo = new THREE.Quaternion();
function mocapLoad() { if (MOCAP.tried) return; MOCAP.tried = true; try { fetch('assets/anims/movimientos.json').then(r => r.ok ? r.json() : null).then(j => { if (j && j.clips) MOCAP.d = j.clips; }).catch(() => { }); } catch (e) { } }
function mocapQ(c, bn, x, out) { const a = c.b[bn]; if (!a) return null; const f = (((x % 1) + 1) % 1) * c.n, i = Math.floor(f) % c.n, j = (i + 1) % c.n; _mq0.fromArray(a, i * 4); _mq1.fromArray(a, j * 4); return out.copy(_mq0).slerp(_mq1, f - Math.floor(f)); }
function mocapApply(av, clip, x, k, skip) { const c = MOCAP.d && MOCAP.d[clip]; if (!c || k < 0.01) return false; if (!av.mbones) { av.mbones = {}; av.obj.traverse(o => { if (o.isBone && c.b[o.name] && !av.mbones[o.name]) av.mbones[o.name] = o; }); }
    for (const bn in av.mbones) { if (MOCAP_SKIP.test(bn) || (skip && skip.test(bn))) continue; if (mocapQ(c, bn, x, _mqo)) av.mbones[bn].quaternion.slerp(_mqo, k); } return true; }
/* #230 r2 cabeza al horizonte: mide hacia dónde apunta la cara (eje frontal medido de la malla, o +z del hueso) y, si sube más de 'arriba' o baja más de 'abajo' (rad),
   gira solo el hueso de la cabeza hasta el límite (mira al pasillo o al montacargas, no al techo). Devuelve cuánto se corrigió (rad, + = venía mirando arriba). */
const _dkHq = new THREE.Quaternion(), _dkHq2 = new THREE.Quaternion(), _dkHf = new THREE.Vector3(), _dkHf2 = new THREE.Vector3();
function dkCabezaHorizonte(av, abajo, arriba) { const h = av && av.bones && av.bones.head; if (!h || !h.parent) return 0; let C = null; try { C = dkMiraCal(av); } catch (e) { C = null; }
  h.updateMatrixWorld(true); h.getWorldQuaternion(_dkHq); const f = _dkHf.copy(C ? C.F : _dkHf2.set(0, 0, 1)).applyQuaternion(_dkHq).normalize(), p = Math.asin(Math.max(-1, Math.min(1, f.y))), pc = Math.max(-abajo, Math.min(arriba, p));
  if (Math.abs(pc - p) < 1e-3) return 0; const hz = Math.hypot(f.x, f.z); if (hz < 1e-3) return 0; const f2 = _dkHf2.set(f.x / hz * Math.cos(pc), Math.sin(pc), f.z / hz * Math.cos(pc));
  const q = _dkHq2.setFromUnitVectors(f, f2); h.parent.getWorldQuaternion(_dkHq).invert(); const hw = h.getWorldQuaternion(new THREE.Quaternion()); h.quaternion.copy(_dkHq.multiply(q).multiply(hw)); h.updateMatrixWorld(true); return p - pc; }
function gltfWalkPose(av, walking, w, now, waving, idlePhase) { gltfPrepareBones(av); gltfCalibrate(av); const W = GLTF_WALK, C = av.calib; const t = now / 1000; if (!av.dkxCtx) { try { dkExpr(av, t, null, { escucha: typeof av.mirarRel === 'number', mirarX: typeof av.mirarRel === 'number' ? av.mirarRel - (av.mirY || 0) * (av.mirK || 0) : undefined }); } catch (e) { } }   /* #230 los ojos llegan al montacargas antes que la cabeza */   /* #229 gesto propio del personaje (peatones y personal del montacargas); al voltear a ver el montacargas, gesto de atención */ av.obj.updateMatrixWorld(true);
    // mezcla suave entre reposo y marcha (evita el "salto" de pose al arrancar o detenerse)
    av.blend = av.blend === undefined ? (walking ? 1 : 0) : av.blend + ((walking ? 1 : 0) - av.blend) * 0.12; const k = av.blend;
    if (!av.gait) { const r = () => 0.88 + Math.random() * 0.24; av.gait = { arm: r(), leg: r(), lean: r(), sway: r(), loose: Math.random() * 0.08 }; }   // cada persona camina distinto
    const G = av.gait, thigh = x => Math.sin(x) + 0.14 * Math.sin(2 * x + 0.6);   // muslo: avance rápido y apoyo largo (no senoidal pura)
    const sw = thigh(w) * k * G.leg, sw2 = thigh(w + Math.PI) * k * G.leg; const breathe = Math.sin(t / 1.1 + idlePhase) * 0.012 * (1 - k);
    // brazos: pegados al cuerpo (bajados casi 90° desde la T-pose y rotados un poco hacia el frente), balanceo con retraso de fase respecto a las piernas y codo relajado que se flexiona al ir adelante
    const ph = 0.35 + (idlePhase % 1) * 0.1, aswL = Math.sin(w + Math.PI - ph) * k, aswR = Math.sin(w - ph) * k; const armIn = 0.12;   // operarias: brazos un poco abiertos para no cruzar las manos sobre el cuerpo
    const aF = W.armFwd * G.arm * (av.fem ? 1.5 : 1), aD = W.armDown * (av.fem ? 0.84 : 1); setBoneWorld(av, 'lArm', C.swing * (aswL * aF + 0.03), -armIn, C.armL * aD); setBoneWorld(av, 'rArm', C.swing * (aswR * aF + 0.03), armIn, C.armR * aD);
    const eL = C.swing * (0.12 + G.loose + (aswL * 0.5 + 0.5) * W.elbow * k), eR = C.swing * (0.12 + G.loose + (aswR * 0.5 + 0.5) * W.elbow * k); const eS = av.fem ? 0.45 : 1;   // codo relajado: se dobla más al ir adelante
    setBoneWorld(av, 'lFore', eL * eS, 0, C.armL * 0.08); setBoneWorld(av, 'rFore', eR * eS, 0, C.armR * 0.08);
    setBoneWorld(av, 'lHand', eL * eS * 0.35, 0, C.armL * 0.12); setBoneWorld(av, 'rHand', eR * eS * 0.35, 0, C.armR * 0.12);   // muñeca suelta siguiendo al antebrazo, palma hacia el muslo
    if (waving) { setBoneWorld(av, 'rArm', 0, 0, C.armR * (-0.3 + Math.sin(t * 7.7) * 0.12)); setBoneWorld(av, 'rFore', 0, 0, C.armR * -0.7); setBoneWorld(av, 'rHand', 0, 0, C.armR * -0.7); }   // mano abierta y recta, alineada al antebrazo
    // piernas: el muslo oscila; la rodilla se flexiona en la fase de vuelo (pierna que avanza) y queda casi recta al apoyar; el pie hace talón-punta
    const kn = x => (Math.max(0, Math.sin(x - 0.9)) ** 1.5 * W.knee + Math.max(0, Math.sin(2 * x + 2.2)) * 0.12) * k * G.leg;   // flexión en vuelo + amortiguación al apoyar
    const kF = av.fem ? 1.35 : 1, kneeL = kn(w) * kF, kneeR = kn(w + Math.PI) * kF;   // operarias: más flexión de rodilla en el vuelo (paso natural, sin patear)
    const CL = C.leg ?? C.swing; const LS = W.legSwing * (av.fem ? 0.72 : 1); setBoneWorld(av, 'lUp', CL * (sw * LS + kneeL * 0.25), 0, C.armL * W.legIn); setBoneWorld(av, 'rUp', CL * (sw2 * LS + kneeR * 0.25), 0, C.armR * W.legIn);   // muslos ligeramente hacia el centro: pasos sobre una línea, no piernas abiertas
    const CK = C.knee ?? CL; setBoneWorld(av, 'lLeg', -CK * kneeL); setBoneWorld(av, 'rLeg', -CK * kneeR);
    const fS = av.fem ? 0.45 : 1; setBoneWorld(av, 'lFoot', CL * fS * (Math.max(-W.foot, Math.min(W.foot, Math.sin(w + 0.4) * 0.28)) * k - kneeL * 0.35)); setBoneWorld(av, 'rFoot', CL * fS * (Math.max(-W.foot, Math.min(W.foot, Math.sin(w + Math.PI + 0.4) * 0.28)) * k - kneeR * 0.35));   // operarias: tobillo más suave (el tenis del modelo exagera la punta)
    // cadera: rebote doble por zancada, vaivén lateral y contrarrotación; tronco inclinado al frente al caminar; hombros compensan
    if (av.bones.hips) { av.bones.hips.position.y = av.hipsY0 + ((Math.abs(Math.cos(w)) * 2.2 - 1.1) * k + breathe * 100 * 0.3) * (av.uScale || 1); }
    const ln = W.lean * G.lean + (av.fem ? -0.14 : 0), sy = G.sway; setBoneWorld(av, 'hips', C.swing * ln * k, Math.sin(w) * 0.10 * k * sy, Math.sin(w + 0.5) * 0.05 * k * sy);   // pelvis gira y cae del lado que avanza
    setBoneWorld(av, 'spine', C.swing * ln * 0.5 * k, -Math.sin(w) * 0.06 * k * sy, -Math.sin(w + 0.5) * 0.04 * k * sy); setBoneWorld(av, 'spine2', C.swing * ln * 0.3 * k, -Math.sin(w) * 0.12 * k * sy, 0);   // hombros contrarrotan a la cadera
    /* #188 contacto visual: si av.mirarRel trae un ángulo (rad, relativo al frente del cuerpo), la cabeza y los hombros voltean hacia ahí con suavidad */
    const mirando = typeof av.mirarRel === 'number'; av.mirK = (av.mirK || 0) + ((mirando ? 1 : 0) - (av.mirK || 0)) * 0.1; if (mirando) av.mirY = (av.mirY ?? av.mirarRel) + (Math.max(-1.25, Math.min(1.25, av.mirarRel)) - (av.mirY ?? av.mirarRel)) * 0.15;
    const mk = av.mirK, my = av.mirY || 0; if (mk > 0.01) setBoneWorld(av, 'spine2', C.swing * ln * 0.3 * k, -Math.sin(w) * 0.12 * k * sy * (1 - mk) + my * 0.3 * mk, 0);
    setBoneWorld(av, 'head', -C.swing * ln * 1.6 * k, ((walking ? Math.sin(t / 1.4 + idlePhase) * 0.18 : Math.sin(t / 1.8 + idlePhase) * 0.4) + Math.sin(w) * 0.06 * k * sy) * (1 - mk) + my * 0.7 * mk, -Math.sin(w) * 0.02 * k);
    if (av.mixamo && av.mocap === true) { mocapLoad();   /* #205 solo donde se pide (peatones del montacargas): en el Dojo chocaba con sus posturas y escondía los brazos */ if (MOCAP.d) { const k2 = av.blend; mocapApply(av, 'caminar', w / (2 * Math.PI), k2 * 0.9, waving ? /^Right(Shoulder|Arm|ForeArm|Hand)$/ : null); mocapApply(av, 'parado', t / MOCAP.d.parado.d + (idlePhase || 0), (1 - k2) * 0.85, waving ? /^Right(Shoulder|Arm|ForeArm|Hand)$/ : null); }
      /* #230 r2 el tronco de captura no se inclina como el procedural y la compensación de la cabeza la dejaba mirando al techo: la cabeza (no el mocap del cuerpo) queda a ±10° del horizonte */ try { av.hExceso = dkCabezaHorizonte(av, .17, .06); } catch (e) { } } }   // la cabeza compensa el giro del tronco y mira al frente

/* #217 Parpadeo para personajes sin huesos de párpados (Ricardo, Ana y el personal Mixamo): los ojos vienen pintados en la textura de la cara.
   Se genera una copia de esa textura con los ojos cerrados (se cubre el ojo con la piel de alrededor y se dibuja la línea de las pestañas)
   y durante el parpadeo se cambia por ella; las pestañas 3D se ocultan ese instante. La posición del ojo en la textura sale de la malla de
   pestañas y del mapeo real (UV) de cada modelo, así que el párpado queda exactamente sobre su ojo. Todo local, nada sale del equipo. */
function parpadeoResolver3(A, b) { const m = A.map(r => r.slice()), x = b.slice(); for (let i = 0; i < 3; i++) { let p = i; for (let j = i + 1; j < 3; j++) if (Math.abs(m[j][i]) > Math.abs(m[p][i])) p = j; [m[i], m[p]] = [m[p], m[i]]; [x[i], x[p]] = [x[p], x[i]]; if (Math.abs(m[i][i]) < 1e-12) return null;
    for (let j = 0; j < 3; j++) if (j !== i) { const f = m[j][i] / m[i][i]; for (let k = i; k < 3; k++) m[j][k] -= f * m[i][k]; x[j] -= f * x[i]; } } return x.map((v, i) => v / m[i][i]); }
function parpadeoInit(av) { try { const r = av && av.obj; if (!r || typeof document === 'undefined') return null; let lash = null, body = null; r.updateMatrixWorld(true);
  r.traverse(o => { if (!o.isSkinnedMesh) return; if (!lash && /Eyelash/i.test(o.name)) lash = o; if (!body && /Body/i.test(o.name) && o.material && o.material.map && o.material.map.image && o.geometry.attributes.uv) body = o; });
  const head = (av.bones && av.bones.head) || r.getObjectByName('Head'); if (!lash || !body || !head) return null; const v = new THREE.Vector3(), W = (m, i) => { v.fromBufferAttribute(m.geometry.attributes.position, i); m.boneTransform(i, v); return v.applyMatrix4(m.matrixWorld).clone(); };
  const lp = []; for (let i = 0; i < lash.geometry.attributes.position.count; i++) lp.push(W(lash, i)); const mid = lp.reduce((a, p) => a.add(p), new THREE.Vector3()).multiplyScalar(1 / lp.length);
  const hq = head.getWorldQuaternion(new THREE.Quaternion()), top = head.children.find(c => /HeadTop/i.test(c.name)), up = (top ? top.position.clone() : new THREE.Vector3(0, 1, 0)).applyQuaternion(hq).normalize();
  const hp = new THREE.Vector3().setFromMatrixPosition(head.matrixWorld), fw = mid.clone().sub(hp); fw.sub(up.clone().multiplyScalar(fw.dot(up))).normalize(); const lat = new THREE.Vector3().crossVectors(up, fw).normalize();
  const ojos = [1, -1].map(sg => { const L = lp.filter(p => Math.sign(p.clone().sub(mid).dot(lat)) === sg); if (L.length < 6) return null; const c = L.reduce((a, p) => a.add(p), new THREE.Vector3()).multiplyScalar(1 / L.length); let mn = 1e9, mx = -1e9; L.forEach(p => { const x = p.clone().sub(c).dot(lat); mn = Math.min(mn, x); mx = Math.max(mx, x); }); return { c, w: mx - mn }; });
  if (!ojos[0] || !ojos[1]) return null; const ww = (ojos[0].w + ojos[1].w) / 2, uv = body.geometry.attributes.uv, P = body.geometry.attributes.position, flip = body.material.map.flipY !== false;
  const img = body.material.map.image, IW = img.width, IH = img.height; if (!IW || !IH) return null; const cv = document.createElement('canvas'); cv.width = IW; cv.height = IH; const g = cv.getContext('2d'); g.drawImage(img, 0, 0);
  const ajustes = ojos.map(o => { const c = o.c.clone().add(up.clone().multiplyScalar(-ww * .12)), rad = ww * .7, C = [];
    for (let i = 0; i < P.count; i++) { const q = W(body, i), d = q.sub(c); if (d.length() > rad || d.dot(fw) < -ww * .6) continue; C.push([d.dot(lat) / ww, d.dot(up) / ww, uv.getX(i), flip ? 1 - uv.getY(i) : uv.getY(i), d.length(), d.dot(fw) / ww]); }
    if (C.length < 8) return null; const blanco = x => { const d = g.getImageData(Math.min(IW - 1, x[2] * IW | 0), Math.min(IH - 1, x[3] * IH | 0), 1, 1).data, mn = Math.min(d[0], d[1], d[2]), mx = Math.max(d[0], d[1], d[2]); return (mn - (mx - mn) * 1.5) / 255; };
    const centro = C.filter(x => Math.hypot(x[0], (x[1] + .03) * 1.6) < .35), p0 = (centro.length ? centro : C).reduce((a, x) => { const w = x[6] === undefined ? (x[6] = blanco(x)) : x[6]; return w > (a[6] === undefined ? (a[6] = blanco(a)) : a[6]) ? x : a; });   /* el globo ocular se reconoce por su parte blanca (la piel es rosada) */   /* vértice más cercano al centro del ojo = la pupila; el globo ocular tiene su propia zona en la textura */
    const isla = x => Math.hypot(x[2] - p0[2], x[3] - p0[3]) < .05, S = C.filter(isla).map(x => [x[0], x[1], x[2] * IW, x[3] * IH]); if (S.length < 6) return null;
    const pielV = C.filter(x => !isla(x)).sort((a, b2) => Math.hypot(a[0], a[1] + .5) - Math.hypot(b2[0], b2[1] + .5))[0];   /* piel justo debajo del ojo (otra zona de la textura) */
    const A = [[0, 0, 0], [0, 0, 0], [0, 0, 0]], bu = [0, 0, 0], bv = [0, 0, 0]; S.forEach(([x, y, pu, pv]) => { const f = [1, x, y]; for (let a = 0; a < 3; a++) { for (let b = 0; b < 3; b++) A[a][b] += f[a] * f[b]; bu[a] += f[a] * pu; bv[a] += f[a] * pv; } });
    const U = parpadeoResolver3(A, bu), V = parpadeoResolver3(A, bv); return U && V ? { U, V, piel: pielV ? [pielV[2] * IW, pielV[3] * IH] : null } : null; });
  if (!ajustes[0] || !ajustes[1]) return null; const tono = (T, x, y) => { const px = T.U[0] + T.U[1] * x + T.U[2] * y, py = T.V[0] + T.V[1] * x + T.V[2] * y, d = g.getImageData(Math.max(0, Math.min(IW - 3, px | 0)), Math.max(0, Math.min(IH - 3, py | 0)), 3, 3).data; let R = 0, G = 0, B = 0; for (let i = 0; i < d.length; i += 4) { R += d[i]; G += d[i + 1]; B += d[i + 2]; } return [R / 9 | 0, G / 9 | 0, B / 9 | 0]; };
  const tonoPx = (px, py) => { const d = g.getImageData(Math.max(0, Math.min(IW - 5, px | 0)), Math.max(0, Math.min(IH - 5, py | 0)), 5, 5).data; let R = 0, G = 0, B = 0; for (let i = 0; i < d.length; i += 4) { R += d[i]; G += d[i + 1]; B += d[i + 2]; } return [R / 25 | 0, G / 25 | 0, B / 25 | 0]; };
  ajustes.forEach(T => { const m0 = T.piel ? tonoPx(T.piel[0], T.piel[1]) : tono(T, 0, -.4), gris = (m0[0] + m0[1] + m0[2]) / 3, mezcla = m0.map(x => (x * .8 + gris * .2) * .9 | 0),   /* un poco más apagado: el globo ocular recibe más luz que la piel de alrededor */ piel = `rgb(${mezcla})`, sombra = `rgb(${mezcla.map(x => x * .78 | 0)})`;
    g.save(); g.setTransform(T.U[1], T.V[1], T.U[2], T.V[2], T.U[0], T.V[0]);   /* desde aquí se dibuja en unidades del ojo: x = a lo ancho, y = hacia arriba */
    const gr = g.createRadialGradient(0, 0, .05, 0, 0, .5); gr.addColorStop(0, piel); gr.addColorStop(.62, piel); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.save(); g.scale(1, .55); g.fillStyle = gr; g.beginPath(); g.arc(0, 0, .52, 0, Math.PI * 2); g.fill(); g.restore();   /* párpado: la piel cubre el ojo con borde suave */
    g.strokeStyle = sombra; g.lineWidth = .035; g.beginPath(); g.moveTo(-.36, .17); g.quadraticCurveTo(0, .3, .36, .17); g.stroke();   /* pliegue del párpado */
    g.strokeStyle = 'rgba(40,28,24,.9)'; g.lineWidth = .05; g.lineCap = 'round'; g.beginPath(); g.moveTo(-.4, .02); g.quadraticCurveTo(0, -.11, .4, .02); g.stroke();   /* línea de pestañas del ojo cerrado */
    g.restore(); });
  const orig = body.material.map, cerr = new THREE.CanvasTexture(cv); ['flipY', 'encoding', 'wrapS', 'wrapT', 'anisotropy', 'magFilter', 'minFilter'].forEach(k => { if (orig[k] !== undefined) cerr[k] = orig[k]; }); cerr.needsUpdate = true;
  const mat = body.material; return { next: 0, t0: -9, dobles: 0, k: 0, aplicar: k => { const c = k > .45; if (c !== !!mat.userData.cerrado) { mat.map = c ? cerr : orig; mat.userData.cerrado = c; lash.visible = !c; } } }; } catch (e) { window.DK_PARP_ERR = e.message; return null; } }
function parpadeo(av, t, dt, hablando) { if (!av || !av.obj) return 0; if (av.parp === undefined) av.parp = parpadeoInit(av); const B = av.parp; if (!B) return 0;
  /* #230 ritmo y duración del perfil (Karla parpadea más y más rápido; Ricardo, Luis y Diego menos); un salto grande de la mirada (X.pideParp) adelanta el parpadeo */
  if (!B.next) B.next = t + 1 + Math.random() * 2; const Xp = av.dkx; if (Xp && Xp.pideParp > B.t0 + .7 && t - Xp.pideParp < .1 && t > B.next - (B.cada || 3) * .6) { B.next = t; Xp.pideParp = 0; }
  if (t > B.next) { B.t0 = t; window.DK_BLINK = (window.DK_BLINK || 0) + 1; const [cada, dur, pd] = dkParpSig(av, hablando), doble = Math.random() < pd && !B.dobles; B.dobles = doble ? 1 : 0; B.dur = dur; B.cada = cada; B.next = t + (doble ? Math.max(.25, dur * 1.75) : cada); }
  const u = (t - B.t0) / (B.dur || .16), k = u < 0 || u > 1 ? 0 : u < .38 ? u / .38 : u < .55 ? 1 : 1 - (u - .55) / .45;   /* cierra rápido, se sostiene un instante y abre un poco más lento */
  B.k = k; B.aplicar(k); return k; }


/* #228 Rostro y piel AAA: materiales creíbles para piel, ojos, labios, cejas y cabello de todos los avatares (Ricardo, Ana, operarios, oficina y peatones).
   Todo se calcula en el equipo una sola vez por malla y se dibuja en el mismo shader de Three.js (nada sale del dispositivo):
   - Piel: máscara por color (tonos de piel, no ropa ni EPP), subsuperficie aproximada (luz cálida que atraviesa orejas, aletas de la nariz y bordes),
     relieve de poros suavizado y sombras de contacto por cavidad de la malla (cuencas de los ojos, pliegue del párpado, debajo de la nariz, comisuras).
   - Ojos: el globo ocular se reconoce por geometría (par de piezas pequeñas de la cabeza o huesos de ojo); queda húmedo (rugosidad baja),
     con normales de córnea, brillo especular (punto de luz) y sombra del párpado superior; durante el parpadeo (#217) se apaga el brillo.
   - Labios: un poco más húmedos (menos rugosos). Piel con color difuso suavizado (la luz se reparte bajo la piel). Cabello y cejas: brillo anisotrópico (doble reflejo a lo largo del mechón) y
     oclusión de raíz a puntas para dar volumen. */
/* #228g ajustes de la ronda final (un solo lugar; las pruebas los comparan contra los valores de la ronda anterior):
   calPunta/calLabio: calor de translucidez en punta de nariz y labios (×0,55; orejas y aletas sin cambio) · narCentro: calor del dorso y la punta frente a las aletas
   cejaTenue: refuerzo de la ceja tenue (Ana, oficina) · limbo: anillo limbal del iris · punto: punto de luz anclado a la córnea
   lejosCav/lejosCont/lejosOcl/lejosSss: a 5-10 m la cara conserva cuencas, contacto bajo la nariz y surcos, y no queda roja uniforme */
const DKR_R4 = { calPunta: .55, calLabio: .55, narCentro: .5, cejaTenue: .42, limbo: .28, punto: .75, lejosCav: .3, lejosCont: .8, lejosOcl: .38, lejosSss: .15 };
function dkrDefs(v) { const f = x => (+x).toFixed(4); return `#define DK_CAL_PUNTA ${f(v.calPunta)}\n#define DK_CAL_LABIO ${f(v.calLabio)}\n#define DK_CEJA_TENUE ${f(v.cejaTenue)}\n#define DK_LIMBO ${f(v.limbo)}\n#define DK_PUNTO ${f(v.punto)}\n#define DK_LEJOS_CAV ${f(v.lejosCav)}\n#define DK_LEJOS_SSS ${f(v.lejosSss)}\n#define DK_LEJOS_OCL ${f(v.lejosOcl)}\n#define DK_LEJOS_CONT ${f(v.lejosCont)}\n`; }
const DKR = { r4: DKR_R4, skin: /body|head|skin|face|cabeza|piel|anatomical|material_0|businessman|ch\d\d_body|spacepirate/i, hair: /hair|bob\d|pelo|cabello|opacity|eyebrow|brow/i, lash: /lash|pesta/i, n: 0 };
function dkrBones(mesh) { const B = mesh.skeleton && mesh.skeleton.bones || [];
  return { isHead: B.map(b => /head|eye|jaw|tongue|brow|blink|teeth/i.test(b.name)), isEye: B.map(b => /(^|[:_ ]|rig|L|R)(Left|Right)?Eye(_\d+)?$/i.test(b.name) && !/blink|brow/i.test(b.name)) }; }
function dkrHeadW(mesh) { const geo = mesh.geometry, n = geo.attributes.position.count, SI = geo.attributes.skinIndex, SW = geo.attributes.skinWeight, head = new Float32Array(n), eye = new Float32Array(n); if (!mesh.isSkinnedMesh || !SI || !SW) return { head, eye };
  const B = dkrBones(mesh); for (let i = 0; i < n; i++) for (let c = 0; c < 4; c++) { const g4 = ['getX', 'getY', 'getZ', 'getW'][c], bi = SI[g4](i), wt = SW[g4](i); if (B.isHead[bi]) head[i] += wt; if (B.isEye[bi]) eye[i] += wt; } return { head, eye }; }
/* marco de la cabeza en el espacio de la malla (no depende de la escala ni de cómo se re-ataron los huesos): centro y coronilla por pesos de los huesos de la cabeza, Y arriba (glTF) y escala = tamaño de la cabeza */
function dkrFrame(mesh) { const P = mesh.geometry.attributes.position, n = P.count, { head } = dkrHeadW(mesh); const hc = new THREE.Vector3(), bc = new THREE.Vector3(), v = new THREE.Vector3(); let hn = 0;
  for (let i = 0; i < n; i++) { v.fromBufferAttribute(P, i); bc.add(v); if (head[i] > .9) { hc.add(v); hn++; } } if (hn < 50) return null; bc.multiplyScalar(1 / n); hc.multiplyScalar(1 / hn);
  const ud = hc.clone().sub(bc), ax = Math.abs(ud.x) > Math.abs(ud.y) && Math.abs(ud.x) > Math.abs(ud.z) ? 'x' : Math.abs(ud.z) > Math.abs(ud.y) ? 'z' : 'y', up = new THREE.Vector3(); up[ax] = Math.sign(ud[ax]) || 1;   /* eje vertical del modelo (Y en Mixamo, Z en los de oficina exportados desde 3ds Max) */ let rr = 0; for (let i = 0; i < n; i++) if (head[i] > .9) { v.fromBufferAttribute(P, i); rr += v.distanceToSquared(hc); } const alto = 4 * Math.sqrt(rr / hn); if (!(alto > 0)) return null; let top = 0;   /* glTF: Y arriba; escala = tamaño de la cabeza */ for (let i = 0; i < n; i++) if (head[i] > .9) { v.fromBufferAttribute(P, i); top = Math.max(top, v.sub(hc).dot(up)); }
  return { hc, up, alto, top: hc.clone().addScaledVector(up, top) }; }
function dkrWeld(geo) { const P = geo.attributes.position, n = P.count; geo.computeBoundingBox(); const bb = geo.boundingBox, q = Math.max(1e-9, bb.max.distanceTo(bb.min) * 2e-5), M = new Map(), w = new Int32Array(n); let k = 0;
  for (let i = 0; i < n; i++) { const key = Math.round(P.getX(i) / q) + ',' + Math.round(P.getY(i) / q) + ',' + Math.round(P.getZ(i) / q); let id = M.get(key); if (id === undefined) { id = k++; M.set(key, id); } w[i] = id; } return { w, k }; }
/* vértices que de verdad dibuja esta malla (varias mallas de un mismo GLB pueden compartir el búfer de posiciones con índices distintos) */
function dkrUsados(geo) { const n = geo.attributes.position.count, u = new Uint8Array(n); if (!geo.index) return u.fill(1); const I = geo.index.array; for (let i = 0; i < I.length; i++) u[I[i]] = 1; return u; }
function dkrTris(geo) { const I = geo.index; if (I) return I.array; const n = geo.attributes.position.count, a = new Uint32Array(n); for (let i = 0; i < n; i++) a[i] = i; return a; }
/* atributo aDk = (cavidad −1..1, ojo 0/1, sombra del párpado 0..1, cabeza 0..1) */
function dkrSkinAttr(mesh, F) { const geo = mesh.geometry; if (geo.attributes.aDk) return; const P = geo.attributes.position, N = geo.attributes.normal, n = P.count, out = new Float32Array(n * 4); geo.setAttribute('aDk', new THREE.BufferAttribute(out, 4));
  if (!N || n < 30) return; const T = dkrTris(geo), { w, k } = dkrWeld(geo), WP = new Float32Array(k * 3), WN = new Float32Array(k * 3);
  for (let i = 0; i < n; i++) { const j = w[i]; WP[j * 3] = P.getX(i); WP[j * 3 + 1] = P.getY(i); WP[j * 3 + 2] = P.getZ(i); WN[j * 3] += N.getX(i); WN[j * 3 + 1] += N.getY(i); WN[j * 3 + 2] += N.getZ(i); }
  for (let j = 0; j < k; j++) { const l = Math.hypot(WN[j * 3], WN[j * 3 + 1], WN[j * 3 + 2]) || 1; WN[j * 3] /= l; WN[j * 3 + 1] /= l; WN[j * 3 + 2] /= l; }
  /* #228f normales torcidas (un vértice con la normal casi al revés da un punto oscuro, p. ej. junto a la comisura): en la cabeza toman la normal de sus caras */
  { const FN = new Float32Array(k * 3); for (let t = 0; t + 2 < T.length; t += 3) { const a = w[T[t]], b = w[T[t + 1]], c = w[T[t + 2]]; const ux = WP[b * 3] - WP[a * 3], uy = WP[b * 3 + 1] - WP[a * 3 + 1], uz = WP[b * 3 + 2] - WP[a * 3 + 2], vx = WP[c * 3] - WP[a * 3], vy = WP[c * 3 + 1] - WP[a * 3 + 1], vz = WP[c * 3 + 2] - WP[a * 3 + 2];
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; for (const q of [a, b, c]) { FN[q * 3] += nx; FN[q * 3 + 1] += ny; FN[q * 3 + 2] += nz; } }
    const { head: hd } = dkrHeadW(mesh), cand = []; let nh = 0; for (let i = 0; i < n; i++) { if (hd[i] < .5) continue; nh++; const j = w[i], l = Math.hypot(FN[j * 3], FN[j * 3 + 1], FN[j * 3 + 2]); if (!(l > 0)) continue; const fx = FN[j * 3] / l, fy = FN[j * 3 + 1] / l, fz = FN[j * 3 + 2] / l;
      if (N.getX(i) * fx + N.getY(i) * fy + N.getZ(i) * fz < .2) cand.push(i, fx, fy, fz); }
    if (cand.length && cand.length / 4 < nh * .02) { for (let q = 0; q < cand.length; q += 4) N.setXYZ(cand[q], cand[q + 1], cand[q + 2], cand[q + 3]); N.needsUpdate = true; geo.userData.dkNormFix = cand.length / 4; } }   /* solo si son pocos (con el orden de caras invertido no se toca nada) */
  /* cavidad: ¿los vecinos quedan por encima del plano tangente? (cóncavo = sombra de contacto; convexo y delgado = orejas y nariz, más subsuperficie) */
  const cav = new Float32Array(k), cnt = new Float32Array(k), edge = (a, b) => { const dx = WP[b * 3] - WP[a * 3], dy = WP[b * 3 + 1] - WP[a * 3 + 1], dz = WP[b * 3 + 2] - WP[a * 3 + 2], l = Math.hypot(dx, dy, dz); if (!l) return; cav[a] += (dx * WN[a * 3] + dy * WN[a * 3 + 1] + dz * WN[a * 3 + 2]) / l; cnt[a]++; };
  for (let t = 0; t + 2 < T.length; t += 3) { const a = w[T[t]], b = w[T[t + 1]], c = w[T[t + 2]]; edge(a, b); edge(b, a); edge(b, c); edge(c, b); edge(a, c); edge(c, a); }
  for (let j = 0; j < k; j++) cav[j] = cnt[j] ? cav[j] / cnt[j] : 0;
  let br = cav.slice(); const tmp = new Float32Array(k), tc = new Float32Array(k);   /* escala amplia (cuenca del ojo, debajo de la nariz) suavizando sobre los vecinos */
  for (let it = 0; it < 5; it++) { tmp.set(br); tc.fill(1); for (let t = 0; t + 2 < T.length; t += 3) { const a = w[T[t]], b = w[T[t + 1]], c = w[T[t + 2]]; tmp[a] += br[b] + br[c]; tmp[b] += br[a] + br[c]; tmp[c] += br[a] + br[b]; tc[a] += 2; tc[b] += 2; tc[c] += 2; } for (let j = 0; j < k; j++) br[j] = tmp[j] / tc[j]; }
  const mix = new Float32Array(k); for (let j = 0; j < k; j++) mix[j] = cav[j] * .45 + br[j] * 1.6; const usW = new Uint8Array(k); for (let t = 0; t < T.length; t++) usW[w[T[t]]] = 1; const abs = Array.from(mix, Math.abs).filter((x, j) => usW[j]).sort((a, b) => a - b), p95 = abs[Math.floor(abs.length * .95)] || 1;   /* solo vértices dibujados por esta malla */
  /* cabeza y ojos por pesos de los huesos */
  const { head, eye: eyeB } = dkrHeadW(mesh);
  /* globos oculares: piezas pequeñas y separadas de la cabeza que vienen en pareja (mismo número de vértices), o vértices pegados al hueso del ojo */
  const par = new Int32Array(k); for (let j = 0; j < k; j++) par[j] = j; const fd = x => { while (par[x] !== x) { par[x] = par[par[x]]; x = par[x]; } return x; };
  for (let t = 0; t + 2 < T.length; t += 3) { const a = fd(w[T[t]]), b = fd(w[T[t + 1]]), c = fd(w[T[t + 2]]); par[b] = a; par[fd(c)] = a; }
  const C = new Map(), vb = new THREE.Vector3(); for (let i = 0; i < n; i++) { const r = fd(w[i]); let c = C.get(r); if (!c) { c = { n: 0, h: 0, e: 0, x: 0, y: 0, z: 0, set: new Set(), bb: new THREE.Box3() }; C.set(r, c); } if (!c.set.has(w[i])) { c.set.add(w[i]); c.n++; c.x += P.getX(i); c.y += P.getY(i); c.z += P.getZ(i); c.bb.expandByPoint(vb.fromBufferAttribute(P, i)); } c.h += head[i]; c.e += eyeB[i]; c.v = (c.v || 0) + 1; }
  const L = [...C.entries()].map(([r, c]) => { const sz = c.bb.getSize(new THREE.Vector3()); return { r, n: c.n, h: c.h / c.v, e: c.e / c.v, c: new THREE.Vector3(c.x / c.n, c.y / c.n, c.z / c.n), esf: Math.min(sz.x, sz.y, sz.z) / Math.max(1e-9, sz.x, sz.y, sz.z) }; }), big = L.reduce((a, c) => c.n > a ? c.n : a, 0), ojo = new Set();
  const up = F ? F.up : new THREE.Vector3(0, 1, 0), alto = F ? F.alto : 1;
  /* malla solo de ojos (p. ej. «Eyes»): todas sus piezas son globos; si no, piezas pegadas al hueso del ojo, o el mejor par de piezas redondas (esfericidad) a la misma altura y separadas a lo ancho */
  const soloOjos = /(^|[^a-z])eyes?([^a-z]|$)/i.test(mesh.name || '') && !/lash|brow|pesta|ceja/i.test(mesh.name || ''), unico = L.filter(a => a.n === big).length === 1; let duo = null;
  L.forEach(a => { if (a.n < 20) return; if (soloOjos) { ojo.add(a.r); return; } if ((a.n === big && unico) || a.n > k * .2) return; if (a.e > .5) { ojo.add(a.r); return; } if (a.h < .9 || a.esf < .28) return;
    const b = L.find(o => o !== a && Math.abs(o.n - a.n) <= .45 * Math.max(o.n, a.n) && o.n >= 20 && o.h > .9 && o.esf >= .28 && (o.n !== big || !unico) && Math.abs(o.c.clone().sub(a.c).dot(up)) < alto * .06 && o.c.distanceTo(a.c) > alto * .05 && o.c.distanceTo(a.c) < alto * .35); const sc = b ? Math.min(a.n, b.n) * (1 - Math.abs(a.n - b.n) / Math.max(a.n, b.n)) : 0; if (b && (!duo || sc > duo[2]) && !(F && F.ojosAparte)) duo = [a, b, sc]; });
  if (duo && !ojo.size) { ojo.add(duo[0].r); ojo.add(duo[1].r); }
  /* cada ojo: centro, hacia dónde mira (normal media del globo) y su tamaño a lo ancho y a lo alto (puede ser solo el casquete frontal); sombra del párpado arriba y en los bordes */
  const E = new Map(); L.forEach(a => { if (ojo.has(a.r)) E.set(a.r, { c: a.c, fw: new THREE.Vector3(), ex: 1e-9, ey: 1e-9 }); }); const hc = F ? F.hc : null, pv = new THREE.Vector3();
  for (let i = 0; i < n; i++) { const e = E.get(fd(w[i])); if (!e) continue; const j = w[i]; e.fw.x += WN[j * 3]; e.fw.y += WN[j * 3 + 1]; e.fw.z += WN[j * 3 + 2]; }
  E.forEach(e => { if (e.fw.lengthSq() < 1e-8 && hc) e.fw.copy(e.c).sub(hc); e.fw.addScaledVector(up, -e.fw.dot(up)).normalize(); e.lat = new THREE.Vector3().crossVectors(up, e.fw).normalize(); });
  for (let i = 0; i < n; i++) { const e = E.get(fd(w[i])); if (!e) continue; pv.fromBufferAttribute(P, i).sub(e.c); e.ex = Math.max(e.ex, Math.abs(pv.dot(e.lat))); e.ey = Math.max(e.ey, Math.abs(pv.dot(up))); }
  for (let i = 0; i < n; i++) { const j = w[i], e = E.get(fd(j)), o = i * 4; out[o] = Math.max(-1, Math.min(1, mix[j] / p95)); out[o + 3] = Math.min(1, head[i]); if (!e) continue;
    pv.fromBufferAttribute(P, i).sub(e.c); const x = pv.dot(e.lat) / e.ex, y = pv.dot(up) / e.ey, R = 1.6, sn = e.lat.clone().multiplyScalar(x).addScaledVector(up, y).addScaledVector(e.fw, Math.sqrt(Math.max(.05, R * R - x * x - y * y))).normalize();
    if (N && N.setXYZ) { N.setXYZ(i, sn.x, sn.y, sn.z); N.needsUpdate = true; }   /* normales de esfera (córnea): el brillo cae donde debe aunque el ojo sea un casquete plano */
    out[o] = Math.max(-1, Math.min(1, x)); out[o + 1] = 1; out[o + 2] = Math.min(1, .8 * smoothstepJS(.1, .85, y) + .45 * smoothstepJS(.7, 1.05, Math.hypot(x, y))); out[o + 3] = Math.max(0, Math.min(1, y * .5 + .5)); }
  /* banda de la ceja sobre cada ojo (canal z negativo en la piel): ahí el trazo pintado de la textura se refuerza (densidad) en lugar de suavizarse */
  if (E.size === 2 && hc) { const EL = [...E.values()]; const D = EL[0].c.distanceTo(EL[1].c); EL.forEach(e => { e.sg = Math.sign(e.c.clone().sub(hc).dot(e.lat)) || 1; e.r = D / 4; });   /* medidas en cuartos de la distancia entre ojos (~1,7 cm): la ceja queda ~2,5 cm sobre el centro del ojo */
    for (let i = 0; i < n; i++) { const o = i * 4; if (out[o + 1] > .5 || head[i] < .5) continue; let bw = 0;
      for (const e of EL) { pv.fromBufferAttribute(P, i).sub(e.c); if (pv.dot(e.fw) < -e.r * .8) continue; const u = pv.dot(e.lat) / e.r * e.sg, y = pv.dot(up) / e.r;
        const th = .46 - .18 * smoothstepJS(-1.2, 1.6, u), yc = 1.32 + .26 * (1 - Math.min(1, ((u - .2) / 1.5) ** 2));
        bw = Math.max(bw, smoothstepJS(th, th * .35, Math.abs(y - yc)) * smoothstepJS(-1.3, -.85, u) * smoothstepJS(1.85, 1.35, u)); }
      if (bw > 0) out[o + 2] = -Math.min(1, bw); } }
  geo.userData.dkOjos = ojo.size; geo.userData.dkOjosC = [...E.values()].map(e => e.c.clone()); geo.userData.dkOjosInfo = L.filter(a => ojo.has(a.r) || (DKR.debug && a.n >= 20 && a.h > .5)).map(a => ({ n: a.n, e: +a.e.toFixed(2), esf: +a.esf.toFixed(2), c: a.c.toArray().map(x => +x.toFixed(3)) })); }
function smoothstepJS(a, b, x) { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); }
/* atributo aDkH = (dirección del mechón xyz, profundidad 0 raíz .. 1 puntas/capa externa) */
function dkrHairAttr(mesh, F) { const geo = mesh.geometry; if (geo.attributes.aDkH) return; const P = geo.attributes.position, N = geo.attributes.normal, n = P.count, out = new Float32Array(n * 4); geo.setAttribute('aDkH', new THREE.BufferAttribute(out, 4)); if (!N) return;
  geo.computeBoundingBox(); const bb = geo.boundingBox, ctr = bb.getCenter(new THREE.Vector3());
  const up = F ? F.up : new THREE.Vector3(0, 1, 0), top = F ? F.top.clone().addScaledVector(F.up, F.alto * .08) : new THREE.Vector3(ctr.x, bb.max.y, ctr.z), hc = F ? F.hc.clone().lerp(F.top, .5) : ctr;
  const r = new Float32Array(n), p = new THREE.Vector3(), nn = new THREE.Vector3(), t = new THREE.Vector3();
  for (let i = 0; i < n; i++) { p.fromBufferAttribute(P, i); nn.fromBufferAttribute(N, i).normalize(); t.copy(p).sub(top); t.addScaledVector(nn, -t.dot(nn)); if (t.lengthSq() < 1e-12) t.copy(up).negate().addScaledVector(nn, nn.dot(up)); t.normalize(); out[i * 4] = t.x; out[i * 4 + 1] = t.y; out[i * 4 + 2] = t.z; r[i] = p.distanceTo(hc); }
  const U = dkrUsados(geo), s = Array.from(r).filter((x, i) => U[i]).sort((a, b) => a - b), r5 = s[Math.floor(s.length * .05)] || 0, r95 = s[Math.floor(s.length * .95)] || 1; for (let i = 0; i < n; i++) out[i * 4 + 3] = Math.max(0, Math.min(1, (r[i] - r5) / Math.max(1e-6, r95 - r5)));
  /* #228d azimut alrededor del eje vertical de la cabeza: a lo largo del mechón casi no cambia, a lo ancho sí (mechones con volumen) */
  const b1 = new THREE.Vector3(1, 0, 0); if (Math.abs(b1.dot(up)) > .9) b1.set(0, 0, 1); b1.addScaledVector(up, -b1.dot(up)).normalize(); const b2 = new THREE.Vector3().crossVectors(up, b1), az = new Float32Array(n * 2);
  for (let i = 0; i < n; i++) { p.fromBufferAttribute(P, i).sub(hc); az[i * 2] = Math.atan2(p.dot(b1), p.dot(b2)); } geo.setAttribute('aDkS', new THREE.BufferAttribute(az, 2)); }
/* #228f sombra de contacto del casco sobre el cabello (segundo canal de aDkS): el pelo que asoma bajo el ala queda oscuro junto al casco */
function dkrCascoPelo(root, F, pelos) { if (!F || !F.mesh || !pelos.length) return 0; const cajas = []; root.updateMatrixWorld(true);
  root.traverse(o => { if (o.isMesh && o.geometry && /helmet|casco|hardhat|hat/i.test((o.name || '') + ' ' + (o.parent && o.parent.name || '')) && !/sticker/i.test(o.name || '')) { o.geometry.computeBoundingBox(); cajas.push(o.geometry.boundingBox.clone().applyMatrix4(o.matrixWorld)); } });
  if (!cajas.length) return 0; const caja = cajas.reduce((a, b) => a.union(b)), mw = F.mesh.matrixWorld, r = F.top.clone().applyMatrix4(mw).distanceTo(F.hc.clone().applyMatrix4(mw)) * .5, v = new THREE.Vector3(); let k = 0;
  pelos.forEach(o => { const A = o.geometry.attributes.aDkS, P = o.geometry.attributes.position; if (!A || A.itemSize < 2 || o.geometry.userData.dkCasco) return; o.geometry.userData.dkCasco = 1;
    for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i).applyMatrix4(o.matrixWorld); const d = caja.distanceToPoint(v), c = 1 - smoothstepJS(0, r, d); if (c > .01) { A.setY(i, c); k++; } } A.needsUpdate = true; }); return k; }
/* #228c subsuperficie por luz: difusa envolvente por canal (el rojo se adentra más allá de la línea de sombra, como la luz que viaja bajo la piel)
   y transmisión en zonas delgadas (orejas, aletas de la nariz) cuando la luz llega por detrás. Se inserta en la función de luz directa de Three. */
function DKR_SSS() { const L = 'reflectedLight.directDiffuse += ( 1.0 - clearcoatDHR ) * irradiance * BRDF_Diffuse_Lambert( material.diffuseColor );', C = THREE.ShaderChunk.lights_physical_pars_fragment;
  if (!C || C.indexOf(L) < 0) return C || '';
  return C.replace(L, L + `
	if ( dkSSSk > 0.0 ) { float dkNLr = dot( geometry.normal, directLight.direction ); vec3 dkI = directLight.color;
		#ifndef PHYSICALLY_CORRECT_LIGHTS
			dkI *= PI;
		#endif
		vec3 dkW = vec3( .42, .17, .1 ), dkWr = clamp( ( vec3( dkNLr ) + dkW ) / ( 1.0 + dkW ), 0.0, 1.0 );
		vec3 dkEx = max( dkWr * dkWr - vec3( max( dkNLr, 0.0 ) ), 0.0 );   // solo lo que falta junto a la línea de sombra: tono cálido, sin aclarar la cara de frente
		vec3 dkTr = vec3( 1.0, .32, .16 ) * pow( clamp( -dkNLr, 0.0, 1.0 ), 1.5 ) * dkThinG * .55;   // oreja y nariz a contraluz
		reflectedLight.directDiffuse += dkSSSk * dkI * BRDF_Diffuse_Lambert( material.diffuseColor ) * ( dkEx + dkTr ); }`); }
/* #228d en la boca, lo que tira a lila o violeta (azul por encima del verde) toma el tono rosado del labio con su misma luminancia */
const DKR_LILA = `vec3 dkDeLila(vec3 c, float z) { if (z <= 0.001) return c; float l = max(dot(c, vec3(.2126, .7152, .0722)), 1e-4);
  float p = smoothstep(-.12, .06, (c.b - c.g) / l) * z; return mix(c, l * vec3(1.26, .91, .87), p); }   /* #228f rosa apagado, sin salmón */
`;
function dkrPatch(m, tipo) { if (!m || !m.isMeshStandardMaterial || m.userData.dkRostro) return; m.userData.dkRostro = tipo; const prev = m.onBeforeCompile, pk = m.customProgramCacheKey, defs = dkrDefs(DKR.r4);   /* #228g valores fijados al parchear */
  m.onBeforeCompile = function (sh, r) { const M = this && this.isMaterial ? this : m; if (prev) prev.call(M, sh, r); sh.uniforms.dkAbierto = { get value() { return M.userData.cerrado ? 0 : 1; } };   /* #217 párpado cerrado: sin brillo húmedo (cada avatar con su propio material) */
    if (tipo === 'piel') {
      const U = dkExU(M); Object.assign(sh.uniforms, { dkExA: U.a, dkExB: U.b, dkExC: U.c, dkFrL: U.l, dkFrU: U.u, dkFrF: U.f, dkOj0: U.o0, dkOj1: U.o1, dkMir: U.m, dkVer: U.v });   /* #229 expresiones: canales de este avatar */
      sh.vertexShader = 'attribute vec4 aDk;\nvarying vec4 vDk;\nattribute vec4 aDk2;\nvarying vec4 vDk2;\nattribute vec4 aDk3;\nvarying vec4 vDk3;\n' + DKX_GLSL + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vDk = aDk; vDk2 = aDk2; vDk3 = aDk3; vDkP = aDkF;\n transformed += dkExDesp(); vDkX = dkExPliegue;')
        .replace('#include <morphnormal_vertex>', '#include <morphnormal_vertex>\n objectNormal = dkExNormal(objectNormal);');
      sh.fragmentShader = 'varying vec4 vDk;\nvarying vec4 vDk2;\nvarying vec4 vDk3;\nvarying float vDkX;\nuniform float dkAbierto;\n' + (tipo === 'piel' ? '#define DK_PIEL_LAB\nuniform vec4 dkMir;\nuniform vec4 dkVer;\nvarying vec4 vDkP;\n' : '') + '\nfloat dkSSSk = 0.0;\nfloat dkThinG = 0.0;\n' + defs + DKR_LILA + sh.fragmentShader.replace('#include <lights_physical_fragment>', `
        diffuseColor.rgb = dkDeLila(diffuseColor.rgb, vDk2.x);   // #228d labios: el parche lila del atlas toma el tono del labio
        float dkMx = max(diffuseColor.r, max(diffuseColor.g, diffuseColor.b)), dkMn = min(diffuseColor.r, min(diffuseColor.g, diffuseColor.b)), dkSat = (dkMx - dkMn) / max(dkMx, 1e-4), dkRG = diffuseColor.r / max(diffuseColor.g, 1e-3);
        float dkSkin = smoothstep(.22, .36, dkSat) * (1.0 - smoothstep(.86, .96, dkSat)) * smoothstep(1.25, 1.55, dkRG) * (1.0 - smoothstep(3.6, 4.8, dkRG)) * smoothstep(.015, .05, dkMx) * step(diffuseColor.b * .92, diffuseColor.g) * (1.0 - vDk.y);
        float dkLip = dkSkin * vDk.w * smoothstep(2.3, 3.4, dkRG) * (1.0 - smoothstep(1.1, 1.6, diffuseColor.g / max(diffuseColor.b, 1e-3)));
        float dkEye = vDk.y, dkBrow = clamp(-vDk.z, 0.0, 1.0) * (1.0 - dkEye), dkHairSh = clamp(vDk.z, 0.0, 1.0) * (1.0 - dkEye), dkThin = smoothstep(.2, .75, -vDk.x) * (1.0 - dkEye);
        float dkRv = .56, dkDark = 0.0;
        #ifdef USE_MAP
          /* separación de frecuencias: el tono amplio (rubor de mejillas, labios) se queda; el moteado fino (pecas rojas, poros) pierde casi todo su color y la mitad de su contraste */
          vec3 dkB = mapTexelToLinear(texture2D(map, vUv, 2.2)).rgb * diffuse; vec3 dkD = diffuseColor.rgb - dkB; float dkDl = dot(dkD, vec3(.2126, .7152, .0722));
          { /* #228c manchas de banda media (rojeces de 4 a 16 texeles en atlas pequeños como el de Ricardo): pierden hasta 90 % de su rojo, con tope para no arrastrar el color de la ropa en las costuras del atlas */
            vec3 dkB4 = mapTexelToLinear(texture2D(map, vUv, 4.2)).rgb * diffuse; float dkLb = max(dot(dkB, vec3(.2126, .7152, .0722)), 1e-3), dkL4 = max(dot(dkB4, vec3(.2126, .7152, .0722)), 1e-3);
            vec3 dkMc = (dkB / dkLb - dkB4 / dkL4) * dkLb;   /* diferencia de cromaticidad (no de brillo): el pelo oscuro o la ropa vecinos en el atlas no cuentan como mancha */
            dkB -= clamp(dkMc, vec3(-.08), vec3(.08)) * .9 * smoothstep(.02, .06, (dkMc.r - .5 * (dkMc.g + dkMc.b)) / dkLb) * dkSkin * (1.0 - dkLip) * (1.0 - dkBrow);
            float dkMl = dkLb / dkL4 - 1.0; dkB *= 1.0 - dkMl / (1.0 + dkMl) * .5 * (1.0 - smoothstep(.1, .22, abs(dkMl))) * dkSkin * (1.0 - dkLip) * (1.0 - dkBrow) * (1.0 - vDk2.x); }   // #228d manchas claras y rojas tenues de banda media: la mitad de su contraste   // solo donde la mancha es más roja que su entorno (en costuras del atlas no tiñe de azul)
          dkDark = smoothstep(.22, .45, -dkDl / max(dot(dkB, vec3(.2126, .7152, .0722)), .02)) * (1.0 - smoothstep(1.25, 1.6, (diffuseColor.r / max(diffuseColor.g, 1e-3)) / max(dkB.r / max(dkB.g, 1e-3), 1e-3)));   // #228c trazos oscuros (cejas, línea de pestañas, barba): conservan su color y no se enrojecen; una mancha roja no cuenta como trazo
          float dkGt = smoothstep(.07, .2, abs(dkDl) / max(dot(dkB, vec3(.2126, .7152, .0722)), .02)); vec3 dkSep = dkB + mix(vec3(dkDl) * mix(.24, .5, dkGt), dkD * mix(.12, .3, dkGt), .2);   // #228d el moteado fino y tenue se calma; poros marcados y rasgos pintados se quedan
          diffuseColor.rgb = mix(diffuseColor.rgb, max(dkSep, vec3(0.0)), dkSkin * (1.0 - dkBrow) * (1.0 - dkDark));
          diffuseColor.rgb = max(diffuseColor.rgb + dkBrow * min(dkDl, 0.0) * 1.35, diffuseColor.rgb * .4);   // ceja: el trazo pintado gana densidad (solo lo que ya es más oscuro)
          { float dkCt = -dkDl / max(dot(dkB, vec3(.2126, .7152, .0722)), .02); diffuseColor.rgb *= 1.0 - DK_CEJA_TENUE * dkBrow * smoothstep(.015, .09, dkCt) * (1.0 - smoothstep(.28, .5, dkCt)); }   // #228g ceja tenue (Ana, oficina): más densa y oscura; la ceja ya marcada (Ricardo) no cambia
          dkRv = .53 + .06 * clamp(1.0 - dot(dkB, vec3(.333)) * 2.2, -1.0, 1.0);   // rugosidad 0,5 a 0,6 con variación suave
          { /* #228d vello de la ceja: trazos inclinados a lo largo de la ceja (no una mancha plana), se desvanecen cuando son más finos que un píxel */
            float dkBs = vDk2.w * 7.0 + vDk.z * .8, dkHs = fract(sin(floor(dkBs) * 91.7 + 3.1) * 4375.85), dkNear = 1.0 - smoothstep(.25, .7, fwidth(dkBs));
            float dkStr = .5 + .5 * sin(dkBs * 6.2832 + dkHs * 2.0), dkInk = smoothstep(.05, .25, -dkDl / max(dot(dkB, vec3(.2126, .7152, .0722)), .02));   // solo donde hay vello pintado (más oscuro que la piel de alrededor)
            diffuseColor.rgb *= mix(1.0, .5 + .62 * dkStr * (.5 + .5 * dkHs), dkBrow * dkNear * dkInk); }
          diffuseColor.rgb = mix(diffuseColor.rgb, dkDeLila(mapTexelToLinear(texture2D(map, vUv, 3.6)).rgb * diffuse, 1.0), smoothstep(.1, .65, vDk2.x) * .85);   // #228f labio: el detalle fino del atlas (manchas del labio inferior) se funde en el tono amplio, degradado suave hacia la piel
        #endif
        float dkNar = min(vDk3.x, 1.0), dkPun = max(vDk3.x - 1.0, 0.0), dkMej = max(vDk3.y, 0.0), dkMen = max(-vDk3.y, 0.0), dkLid = vDk3.z, dkHum = max(vDk3.w, 0.0), dkPes = max(-vDk3.w, 0.0);   // #228f zonas del rostro
        diffuseColor.rgb = dkDeLila(diffuseColor.rgb, vDk2.x); diffuseColor.rgb *= mix(vec3(1.0), vec3(1.06, .95, .95), vDk2.x * dkSkin * .6 * DK_CAL_LABIO);   // #228g tinte del labio ×0,55 #228d labios con color, sin parche lila
        dkThin = max(dkThin, vDk2.y * .9 * (1.0 - dkEye));   // #228d oreja: borde y lóbulo delgados, la luz los atraviesa
        float dkScl = dkEye * smoothstep(.35, .6, dkMx) * (1.0 - smoothstep(.12, .32, dkSat)); diffuseColor.rgb *= mix(vec3(1.0), vec3(.8, .76, .71), dkScl);
        { float dkRi = length(vec2(vDk.x, vDk.w * 2.0 - 1.0)); diffuseColor.rgb *= 1.0 - dkEye * (DK_LIMBO * smoothstep(.34, .5, dkRi) * (1.0 - smoothstep(.52, .66, dkRi)) + DK_LIMBO * .43 * (1.0 - smoothstep(.4, .52, dkRi))); }   // #228g anillo limbal oscuro e iris menos lavado: el ojo deja de verse vidrioso   // #228f ~0,75   // esclera gris cálido (~0,85), no blanco puro
        normal = normalize(mix(normal, geometryNormal, .42 * dkSkin * (1.0 - dkBrow)));   // poros más suaves: la luz se difunde bajo la piel
        diffuseColor.rgb *= mix(vec3(1.0), vec3(1.04, .96, .97), dkLip * .6 * DK_CAL_LABIO);
#ifdef DK_PIEL_LAB
#define DK_LAB_W .4
#define DK_LAB_Y -1.03
#define DK_LAB_H .18
        { vec2 dkLq = vec2(vDkP.x / DK_LAB_W, (vDkP.y - DK_LAB_Y) / DK_LAB_H); float dkLb2 = dkMir.w * step(.001, vDkP.w) * (1.0 - smoothstep(.75, 1.0, length(dkLq))) * smoothstep(-.4, -.1, vDkP.z) * dkSkin; diffuseColor.rgb *= mix(vec3(1.0), vec3(1.08, .62, .72), dkLb2); }   /* lápiz labial por perfil (dkMir.w): tono rosa frambuesa satinado que conserva el relieve del labio */
#endif
        diffuseColor.rgb *= mix(vec3(1.0), vec3(1.04, .985, .975), dkMej * dkSkin * .7) * mix(vec3(1.0), vec3(.95, .99, 1.03), dkMen * dkSkin);   // #228f mejillas tibias, mentón más frío (sin naranja uniforme)
        diffuseColor.rgb *= mix(vec3(1.0), vec3(1.05, .95, .95), dkLid * dkSkin * .5) * mix(vec3(1.0), vec3(1.05, .96, .95), dkNar * dkSkin * .5 * (1.0 - (1.0 - DK_CAL_PUNTA) * clamp(dkPun, 0.0, 1.0)));   // #228f párpados y nariz: sangre bajo piel delgada
        diffuseColor.rgb *= 1.0 - .5 * dkPes * (1.0 - dkEye);   // #228f línea de pestañas superior más oscura: mirada con profundidad   // #228c labios: un poco más rosados (sangre bajo la mucosa), no grises
        roughnessFactor = mix(roughnessFactor, dkRv - .05 * dkThin, dkSkin); roughnessFactor = mix(roughnessFactor, .34, dkLip * .75); roughnessFactor = mix(roughnessFactor, .65, dkBrow * .6); float dkCorV = 1.0 - smoothstep(.42, .62, length(vec2(vDk.x, vDk.w * 2.0 - 1.0))); roughnessFactor = mix(roughnessFactor, mix(.36, .08, dkCorV), dkEye);   // #228f esclera semimate, córnea húmeda
        roughnessFactor = mix(roughnessFactor, .66, dkPun * dkSkin); roughnessFactor = mix(roughnessFactor, .34, dkHum * (1.0 - dkEye));   // #228f punta de la nariz sin parche brillante; borde del párpado inferior húmedo
        roughnessFactor = mix(roughnessFactor, .2, vDk2.x * smoothstep(.0, .4, dot(normal, normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz))) * .85);   // #228d labio inferior húmedo (mira hacia arriba): brillo especular suave
        dkSSSk = dkSkin * (1.0 - dkBrow) * (1.0 - dkDark) * smoothstep(.05, .16, dot(diffuseColor.rgb, vec3(.2126, .7152, .0722))) * (1.0 - .5 * dkMen) * (1.0 - (1.0 - DK_CAL_PUNTA) * clamp(dkPun, 0.0, 1.0)) * (1.0 - (1.0 - DK_CAL_LABIO) * smoothstep(.0, .6, vDk2.x)); dkThinG = dkThin; dkSSSk *= 1.0 - DK_LEJOS_SSS * smoothstep(.0012, .0042, length(fwidth(vViewPosition)));   // #228g de lejos menos rojo uniforme; punta de la nariz y labios: calor de translucidez ×0,55 (orejas y aletas sin cambio), degradado suave a la mejilla   // #228c las cejas y lo oscuro no se enrojecen
        #include <lights_physical_fragment>`).replace('#include <lights_physical_pars_fragment>', DKR_SSS()).replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        { vec3 dkPl = vec3(1.0) - clamp(vDkX, 0.0, .6) * vec3(.42, .52, .55); reflectedLight.directDiffuse *= dkPl; reflectedLight.indirectDiffuse *= dkPl; }   /* #229 pliegues de la expresión (surco nasolabial, hoyuelo, patas de gallo, entrecejo, frente): sombra cálida que aparece con el gesto; va después de la luz (antes el mapa de la piel la borraba) */
        if (dkVer.z > .02 && vDkP.w > 0.0) { float dkYb = vDkP.y + .95, dkAx = abs(vDkP.x) / .42, dkLn = 1.0 - dkAx * dkAx;
          float dkJ = smoothstep(.0, .012, dkYb + .075 * dkLn) * (1.0 - smoothstep(-.004, .008, dkYb)) * smoothstep(.0, .12, dkLn) * smoothstep(.02, .15, dkVer.z) * smoothstep(-.5, -.15, vDkP.z);
          vec3 dkJm = mix(vec3(1.0), vec3(.06, .02, .02), dkJ); reflectedLight.directDiffuse *= dkJm; reflectedLight.indirectDiffuse *= dkJm; reflectedLight.directSpecular *= 1.0 - .85 * dkJ; }   /* #241 interior de la boca: la franja del labio inferior que se estira al bajar la mandíbula (forma de lente, cerrada en las comisuras) se ve oscura */   /* #229 pliegues de la expresión (surco nasolabial, hoyuelo, patas de gallo, entrecejo, frente): sombra cálida que aparece con el gesto; va después de la luz (antes el mapa de la piel la borraba) */
        { float dkFar = smoothstep(.0012, .0042, length(fwidth(vViewPosition)));   // #228d plano medio (pixel ≥ 2-4 mm): cuencas menos hundidas y ojos con brillo visible
          float dkCv = clamp(vDk.x, 0.0, 1.0) * (1.0 - vDk.y) * (1.0 - DK_LEJOS_CAV * dkFar), dkTh = max(smoothstep(.2, .75, -vDk.x), vDk2.y * .9) * (1.0 - vDk.y);
          float dkOcc = 1.0 - mix(.18, .5, dkSkin) * dkCv;   // sombras de contacto: cuencas, pliegue del párpado, bajo la nariz, surco nasolabial, comisuras, bajo la mandíbula
          dkOcc *= 1.0 - .5 * vDk.y * vDk.z * (1.0 - .2 * dkFar);   // párpado superior sobre el ojo: el globo no se ve incrustado en blanco
          dkOcc *= 1.0 - (.28 + .2 * dkFar) * vDk.y * smoothstep(.55, .85, vDk.w) - .22 * dkFar * vDk.y;   // #228f tercio superior del globo a la sombra del párpado; de lejos el ojo entero se integra al rostro
          dkOcc *= 1.0 - .35 * dkNar * clamp(vDk.x, 0.0, 1.0) * (1.0 - vDk.y) - .25 * dkPes * (1.0 - vDk.y);   // #228f fosas nasales y línea de pestañas más oscuras
          dkOcc *= 1.0 - .38 * clamp(vDk.z, 0.0, 1.0) * (1.0 - vDk.y);
          dkOcc *= 1.0 - DK_LEJOS_OCL * dkFar * smoothstep(.05, .5, vDk.x) * (1.0 - vDk.y) * dkSkin;   // #228g a 5-10 m: cuencas, bajo la nariz y surcos con sombra de contacto amplia (el rostro no se aplana)   // el cabello hace sombra de contacto sobre sien y frente
          vec3 dkO3 = pow(vec3(dkOcc), mix(vec3(1.0), vec3(.72, 1.06, 1.16), dkSkin));   // la sombra en piel es cálida (sangre), nunca gris o verdosa
          dkO3 *= vec3(1.0) - vDk2.z * (1.0 - vDk.y) * (1.0 + DK_LEJOS_CONT * dkFar) * vec3(.3, .4, .42);   // #228g a 5-10 m el contacto bajo la nariz y en los surcos se refuerza (antes se apagaba)   // #228e contacto (bajo la nariz, surcos, párpado inferior, bajo la ceja): oscurece más el verde y el azul que el rojo, sombra cálida sin tinte gris verdoso
          dkOcc *= 1.0 - .4 * vDk2.z * (1.0 - vDk.y) * (1.0 + DK_LEJOS_CONT * dkFar);
          reflectedLight.indirectDiffuse *= dkO3; reflectedLight.directDiffuse *= mix(vec3(1.0), dkO3, .8); reflectedLight.indirectSpecular *= dkOcc * dkOcc; reflectedLight.directSpecular *= mix(1.0, dkOcc, .85);
          float dkNV = clamp(dot(normal, geometry.viewDir), 0.0, 1.0), dkRim = pow(1.0 - dkNV, 3.0);
          vec3 dkL = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse;
          reflectedLight.directDiffuse += dkSSSk * dkL * vec3(.34, .04, -.06) * (.6 * dkTh * (.45 + .55 * max(max(dkNar, vDk2.y), dkLid)) * (1.0 - .45 * dkMej) + .12 * dkRim + .22 * max(max(dkNar * (1.0 - .5 * clamp(dkPun, 0.0, 1.0)), dkLid * .8), vDk2.x * .33)) * (1.0 - .35 * dkFar);   // #228g de lejos el rostro no queda rojo uniforme   // #228f calor en orejas, aletas de la nariz, párpados y labios; mejillas sin rubor de irritación   // desplaza el tono hacia el rojo sin aclarar la cara   // subsuperficie: luz cálida que atraviesa orejas, aletas de la nariz y labios
          reflectedLight.indirectDiffuse *= mix(vec3(1.0), vec3(1.035, .985, .965), dkSkin * (1.0 - vDk.y) * (1.0 - .8 * dkMen));   // #228f el mentón no se tiñe de naranja
          vec3 dkEar = mix(vec3(1.0), vec3(1.25, .85, .79), vDk2.y * dkSSSk); reflectedLight.directDiffuse *= dkEar; reflectedLight.indirectDiffuse *= mix(vec3(1.0), dkEar, .7);   // #228d oreja translúcida: borde y lóbulo rojo cálido   // en la sombra la piel conserva su calidez (sangre bajo la piel)
          vec3 dkR = reflect(-geometry.viewDir, normal); float dkW = vDk.y * dkAbierto * (1.0 - vDk.z * .6 * (1.0 - .6 * dkFar)), dkYe = vDk.w * 2.0 - 1.0;
          float dkCor = 1.0 - smoothstep(.42, .62, length(vec2(vDk.x, dkYe)));   // #228f córnea (iris): el único lugar con reflejo puntual
          reflectedLight.directSpecular *= 1.0 - .75 * vDk.y * (1.0 - dkCor);   // #228f la esclera no brilla entera (sin ojos blanquecinos a distancia)
          float dkMuy = smoothstep(.0045, .009, length(fwidth(vViewPosition))) * dkAbierto;   /* #230 r2 LOD del ojo (cuerpo completo y grupo, ojo de 2-6 px): la esclera se apaga y el iris se oscurece, el brillo no crece más que el iris: se lee hacia dónde mira */
          { float dkEs = vDk.y * (1.0 - dkCor), dkIr = vDk.y * dkCor; vec3 dkLo = vec3(1.0 - .45 * dkMuy * dkEs - .35 * dkMuy * dkIr); reflectedLight.directDiffuse *= dkLo; reflectedLight.indirectDiffuse *= dkLo; reflectedLight.directSpecular *= 1.0 - .6 * dkMuy * vDk.y; }
          float dkPt = smoothstep(.986 - .04 * dkFar, .995 - .022 * dkFar, dot(dkR, normalize(vec3(-.17, .22, .96))));
          dkPt = max(dkPt, DK_PUNTO * (1.0 - smoothstep(.04, .09 + .05 * dkFar, length(vec2(vDk.x - .14, dkYe - .16)))) * smoothstep(.45, .85, clamp(dot(normal, geometry.viewDir), 0.0, 1.0)));   // #228g punto de luz anclado a la córnea (arriba, del lado de la luz): húmedo aunque la mirada se desvíe
          reflectedLight.directSpecular += dkW * dkCor * (dkPt * (1.6 + 2.2 * dkFar) * (1.0 - .8 * dkMuy) + smoothstep(.993, .998, dot(dkR, normalize(vec3(.2, -.1, .97)))) * .3);   // brillo de córnea (punto de luz)
          reflectedLight.directSpecular += vDk.y * dkAbierto * smoothstep(-1.0, -.86, dkYe) * (1.0 - smoothstep(-.8, -.64, dkYe)) * (1.0 - smoothstep(.55, .95, abs(vDk.x))) * .22;   // línea húmeda del párpado inferior
          reflectedLight.indirectSpecular *= 1.0 - .8 * vDk.y;
          reflectedLight.directSpecular += dkHum * (1.0 - vDk.y) * dkAbierto * .04 * smoothstep(.3, .7, dkNV) * (1.0 - .6 * dkFar);   // #228f franja húmeda fina en el borde del párpado inferior
          reflectedLight.directSpecular *= 1.0 - .45 * dkPun * dkSkin; reflectedLight.indirectSpecular *= 1.0 - .45 * dkPun * dkSkin;   // #228f punta y columela de la nariz: reflejo pequeño, no parche claro   // #228e plano medio: el ojo entero lee húmedo y claro (el punto de luz es más chico que un píxel)
          reflectedLight.indirectSpecular *= 1.0 - .5 * dkSSSk * (1.0 - dkLip) * (1.0 - vDk.y); }   // #228c la piel no refleja el entorno blanco como un velo gris (F0 ~0,028 de la piel, no 0,04)   // el reflejo del entorno no lava el iris`);
    } else if (tipo === 'pelo') {
      sh.vertexShader = 'attribute vec4 aDkH;\nvarying vec4 vDkH;\nattribute vec2 aDkS;\nvarying float vDkS;\nvarying float vDkC;\n' + sh.vertexShader.replace('#include <defaultnormal_vertex>', `#include <defaultnormal_vertex>
        vDkS = aDkS.x; vDkC = aDkS.y;
        vec3 dkT = aDkH.xyz;
        #ifdef USE_SKINNING
          dkT = (skinMatrix * vec4(dkT, 0.0)).xyz;
        #endif
        vDkH = vec4(dot(dkT, dkT) > 1e-8 ? normalize(normalMatrix * dkT) : vec3(0.0, 1.0, 0.0), aDkH.w);`);
      sh.fragmentShader = 'varying vec4 vDkH;\nvarying float vDkS;\nvarying float vDkC;\n' + sh.fragmentShader.replace('#include <alphatest_fragment>', `float dkA0 = diffuseColor.a;
        #ifdef ALPHATEST
          { float dkThr = float(ALPHATEST);
          #ifdef USE_MAP
            float dkCov = texture2D(map, vUv, 3.0).a, dkPx = max(fwidth(vUv.x), fwidth(vUv.y)) * 1024.0;   // mechón ralo más fino que un píxel (lejos): se retira en vez de salir pixelado y gris
            dkThr = mix(dkThr, .97, (1.0 - smoothstep(.12, .4, dkCov)) * smoothstep(1.2, 3.0, dkPx));
          #endif
            diffuseColor.a = clamp((dkA0 - dkThr) / max(fwidth(dkA0), 1e-4) + .5, 0.0, 1.0);   // alfa afilado: con alpha-to-coverage (MSAA) el borde del mechón sale suave, sin dientes de sierra
            if (diffuseColor.a < .02) discard; }
        #endif
        diffuseColor.rgb *= mix(.45, 1.0, smoothstep(.2, .85, dkA0)) * mix(.55, 1.0, smoothstep(.0, .35, vDkH.w)) * (1.0 - .3 * vDkC);   // #228f orillas del mechón y raíz más oscuras: sin mechones grises con dientes de sierra`).replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        { vec3 dkT = vDkH.xyz - normal * dot(vDkH.xyz, normal); dkT = dot(dkT, dkT) > 1e-6 ? normalize(dkT) : vec3(0.0, 1.0, 0.0);
          vec3 dkLd = normalize(vec3(-.35, .75, .55)), dkH = normalize(dkLd + geometry.viewDir);
          float dk1 = dot(normalize(dkT + normal * .12), dkH), dk2 = dot(normalize(dkT - normal * .18), dkH);
          float dkS1 = pow(sqrt(max(0.0, 1.0 - dk1 * dk1)), 110.0), dkS2 = pow(sqrt(max(0.0, 1.0 - dk2 * dk2)), 26.0);
          float dkLi = clamp(dot(reflectedLight.directDiffuse + reflectedLight.indirectDiffuse, vec3(.333)) / max(dot(diffuseColor.rgb, vec3(.333)), .04), 0.0, 2.5);
          float dkOcc = mix(.34, 1.0, smoothstep(0.0, .85, vDkH.w));   // volumen: raíz y capas internas más oscuras
          float dkAz = vDkS * 90.0, dkNr = 1.0 - smoothstep(.7, 1.8, fwidth(dkAz)), dkSt = mix(.5, .6 * (.5 + .5 * sin(dkAz)) + .4 * (.5 + .5 * sin(dkAz * 2.37 + 1.3)), dkNr);   // #228d mechones: claros y oscuros a lo ancho, finos solo de cerca
          dkOcc *= mix(1.0, .72 + .56 * dkSt, .8); dkOcc *= 1.0 - .6 * vDkC;   // #228f sombra de contacto del casco sobre el pelo
          reflectedLight.indirectDiffuse *= dkOcc; reflectedLight.directDiffuse *= mix(1.0, dkOcc, .7); reflectedLight.indirectSpecular *= dkOcc * .6;
          reflectedLight.directSpecular = reflectedLight.directSpecular * .5 + (vec3(dkS1 * .26) + dkS2 * .42 * normalize(diffuseColor.rgb + 1e-3) * dkMxH(diffuseColor.rgb)) * dkLi * dkOcc * (.5 + dkSt); }`)
        .replace('void main() {', 'float dkMxH(vec3 c) { return clamp(max(c.r, max(c.g, c.b)) * 2.2, .25, 1.0); }\nvoid main() {');
    } };
  m.customProgramCacheKey = () => (pk ? pk.call(m) : '') + '-dkr-' + tipo + (tipo === 'piel' ? defs.replace(/[^0-9.]/g, '') : ''); m.needsUpdate = true; }
function dkrTipo(o) { const m = o.material, mn = m.name || '', on = o.name || '';
  if (DKR.lash.test(mn + ' ' + on)) return 'lash'; if (DKR.hair.test(mn)) return 'pelo'; if (DKR.skin.test(mn)) return m.map && o.isSkinnedMesh ? 'piel' : null;   /* el nombre del material manda: «…_opacity» en el nombre de la malla no vuelve pelo a la cara */
  if (DKR.hair.test(on)) return 'pelo'; return m.map && o.isSkinnedMesh && DKR.skin.test(on) ? 'piel' : null; }
/* pestañas como capa translúcida (mezcla, sin recorte): sin puntos negros sueltos en la línea de pestañas a ninguna distancia */
function dkrLash(o) { const m = o.material; if (!m || !m.isMeshStandardMaterial || !m.map || m.userData.dkLashOf) return; DKR.lashes = DKR.lashes || new WeakMap(); let c = DKR.lashes.get(m);
  if (!c) { c = m.clone(); c.userData = { dkLashOf: 1, hum: 1 }; c.transparent = true; c.depthWrite = false; c.alphaTest = .03; c.opacity = .7; c.roughness = .75; c.metalness = 0; c.envMapIntensity = .2; c.side = THREE.DoubleSide; DKR.lashes.set(m, c); }
  o.material = c; o.renderOrder = 2; o.castShadow = false; }
/* sombra de contacto del cabello sobre la piel (canal z positivo): sien, frente y nuca junto al pelo se oscurecen; distancias en el mundo con rejilla */
function dkrSombraPelo(F, pieles, pelos) { if (!F || !F.mesh || !pelos.length || pieles.every(o => o.geometry.userData.dkPelo)) return;   /* una vez por geometría compartida */ const mw = F.mesh.matrixWorld, rW = F.top.clone().applyMatrix4(mw).distanceTo(F.hc.clone().applyMatrix4(mw)) * .16;   /* contacto: ~1,5 cm junto al pelo, no toda la cara que enmarca la melena */ if (!(rW > 0)) return;
  const G = new Map(), key = (x, y, z) => x + ',' + y + ',' + z, v = new THREE.Vector3();
  /* pestañas y cejas que vienen en el mismo material que el pelo no proyectan esta sombra (si no, ojeras en la cuenca) */
  const OJ = []; pieles.forEach(o => (o.geometry.userData.dkOjosC || []).forEach(c => OJ.push(c.clone().applyMatrix4(o.matrixWorld)))); const rOj = OJ.length >= 2 ? OJ[0].distanceTo(OJ[1]) * .8 : 0;
  pelos.forEach(o => { const P = o.geometry.attributes.position, U = dkrUsados(o.geometry); for (let i = 0; i < P.count; i++) { if (!U[i]) continue; v.fromBufferAttribute(P, i).applyMatrix4(o.matrixWorld); if (rOj && OJ.some(c => c.distanceTo(v) < rOj)) continue; const k = key(Math.floor(v.x / rW), Math.floor(v.y / rW), Math.floor(v.z / rW)); let a = G.get(k); if (!a) G.set(k, a = []); a.push(v.x, v.y, v.z); } });
  pieles.forEach(o => { const geo = o.geometry, A = geo.attributes.aDk, P = geo.attributes.position; if (!A || geo.userData.dkPelo) return; geo.userData.dkPelo = 1;
    for (let i = 0; i < P.count; i++) { if (A.getY(i) > .5 || A.getW(i) < .4 || A.getZ(i) < 0) continue; v.fromBufferAttribute(P, i).applyMatrix4(o.matrixWorld); const cx = Math.floor(v.x / rW), cy = Math.floor(v.y / rW), cz = Math.floor(v.z / rW); let d2 = rW * rW;
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (let c = -1; c <= 1; c++) { const L = G.get(key(cx + a, cy + b, cz + c)); if (L) for (let j = 0; j < L.length; j += 3) { const dx = L[j] - v.x, dy = L[j + 1] - v.y, dz = L[j + 2] - v.z, q = dx * dx + dy * dy + dz * dz; if (q < d2) d2 = q; } }
      const sh = 1 - smoothstepJS(rW * .12, rW, Math.sqrt(d2)); if (sh > .01) A.setZ(i, sh); }
    A.needsUpdate = true; }); }
/* #228d rasgos del rostro por proporciones (en distancias entre ojos D, desde el punto medio de los ojos): atributo aDk2 = (labios, oreja, sombra de contacto extra, posición a lo largo de la ceja).
   Labios: elipse de la boca (ahí se corrige el tinte lila del atlas y el labio inferior queda húmedo). Oreja: borde y lóbulo con subsuperficie roja.
   Contacto: bajo la nariz (no la columela), surcos nasolabiales, comisuras, línea del párpado inferior y bajo la ceja. Ceja: coordenada para dibujar vellos. */
/* #229 r2 peso de la cara por huesos (cabeza, ojos, cejas, párpados, mandíbula, labios, comisuras, mejillas): solo si la malla tiene huesos de cara además de la cabeza */
function dkExCaraW(mesh) { const B = mesh.skeleton && mesh.skeleton.bones || [], geo = mesh.geometry, SI = geo.attributes.skinIndex, SW = geo.attributes.skinWeight; if (!mesh.isSkinnedMesh || !SI || !SW) return null;
  const es = B.map(b => /head|eye|jaw|tongue|brow|blink|teeth|mouth|lip|cheek|nose/i.test(b.name)); if (!B.some(b => /mouth|lip|cheek/i.test(b.name))) return null; const n = geo.attributes.position.count, cw = new Float32Array(n);
  for (let i = 0; i < n; i++) for (let c = 0; c < 4; c++) { const g4 = ['getX', 'getY', 'getZ', 'getW'][c]; if (es[SI[g4](i)]) cw[i] += SW[g4](i); } return cw; }
function dkrRasgos(F, pieles) { if (!F || !F.mesh) return; const OJ = [], v = new THREE.Vector3(); let hc = null;
  pieles.forEach(o => (o.geometry.userData.dkOjosC || []).forEach(c => OJ.push(c.clone().applyMatrix4(o.matrixWorld))));
  const mw = F.mesh.matrixWorld; hc = F.hc.clone().applyMatrix4(mw); const up = F.up.clone().transformDirection(mw).normalize();
  pieles.forEach(o => { const geo = o.geometry; if (!geo.attributes.aDkF) geo.setAttribute('aDkF', new THREE.BufferAttribute(new Float32Array(geo.attributes.position.count * 4), 4)); if (!geo.attributes.aDk3) geo.setAttribute('aDk3', new THREE.BufferAttribute(new Float32Array(geo.attributes.position.count * 4), 4)); if (geo.attributes.aDk2) return; geo.setAttribute('aDk2', new THREE.BufferAttribute(new Float32Array(geo.attributes.position.count * 4), 4)); });
  if (OJ.length < 2) return; const A = OJ[0], B = OJ.reduce((m, c) => c.distanceTo(A) > m.distanceTo(A) ? c : m, OJ[1]);
  const D = A.distanceTo(B); if (!(D > 0)) return; const M = A.clone().add(B).multiplyScalar(.5), lat = B.clone().sub(A); lat.addScaledVector(up, -lat.dot(up)).normalize();
  const fw = new THREE.Vector3().crossVectors(lat, up).normalize(); if (fw.dot(M.clone().sub(hc)) < 0) fw.negate();
  const S = smoothstepJS, seg = (x, y, ax, ay, bx, by) => { const dx = bx - ax, dy = by - ay, t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy))); return Math.hypot(x - ax - t * dx, y - ay - t * dy); };
  /* #229 marco de la cara para las expresiones: u hacia la izquierda del personaje, y arriba, w al frente (en distancias entre ojos), en el espacio de la malla */
  const izq = new THREE.Vector3().crossVectors(up, fw), sgI = lat.dot(izq) < 0 ? -1 : 1;
  pieles.forEach(o => { const geo = o.geometry, P = geo.attributes.position, A1 = geo.attributes.aDk, out = geo.attributes.aDk2, o3 = geo.attributes.aDk3, oF = geo.attributes.aDkF; if (!A1 || geo.userData.dkRasgos) return; geo.userData.dkRasgos = 1; const cw = dkExCaraW(o);   /* #229 r3 huesos en la cara (oficina) */
    if (oF) { const m3 = new THREE.Matrix3().setFromMatrix4(o.matrixWorld).invert(), L = lat.clone().multiplyScalar(sgI).applyMatrix3(m3), Dl = D * L.length(); geo.userData.dkExFr = [L.normalize(), up.clone().applyMatrix3(m3).normalize(), fw.clone().applyMatrix3(m3).normalize(), Dl];
      /* r3 centro de giro de cada globo ocular (en la malla): detrás del casquete visible, a un radio del frente */
      { const Fm = geo.userData.dkExFr[2], Lm = geo.userData.dkExFr[0], Cs = geo.userData.dkOjosC || []; if (Cs.length === 2) { const q = new THREE.Vector3(); geo.userData.dkExOjos = Cs.map(c => { let zf = -1e9, ex = 0, k = 0;
          for (let i = 0; i < P.count; i++) { if (A1.getY(i) <= .5) continue; q.fromBufferAttribute(P, i).sub(c); if (q.length() > Dl * .4) continue; zf = Math.max(zf, q.dot(Fm)); ex = Math.max(ex, Math.abs(q.dot(Lm))); k++; }
          return k > 8 ? c.clone().addScaledVector(Fm, zf - Math.max(ex, Dl * .14) * 1.05) : c.clone(); }); } }
      /* #229 r2 modelos con huesos en la cara (oficina: comisuras, labios, mejillas): esos vértices no pesan a la cabeza, pero también se mueven con el gesto (antes la boca quedaba fija y salía una marca en la comisura) */
      if (cw) for (let i = 0; i < P.count; i++) { if (A1.getY(i) > .5 || A1.getW(i) >= .3 || cw[i] < .3) continue; v.fromBufferAttribute(P, i).applyMatrix4(o.matrixWorld).sub(M);
        oF.setXYZW(i, v.dot(lat) / D * sgI, v.dot(up) / D, v.dot(fw) / D, Math.min(1, S(.3, .75, cw[i])) * .5); } }   /* r3 a la mitad: sus huesos ya mueven la comisura */
    for (let i = 0; i < P.count; i++) { if (A1.getY(i) > .5 || A1.getW(i) < .3) continue; v.fromBufferAttribute(P, i).applyMatrix4(o.matrixWorld).sub(M);
      const u = v.dot(lat) / D, y = v.dot(up) / D, w = v.dot(fw) / D, au = Math.abs(u), del = S(-.45, -.15, w);   /* del: cara de frente (no la nuca ni el interior de la boca hacia atrás) */
      if (oF) oF.setXYZW(i, u * sgI, y, w, Math.min(1, S(.3, .75, A1.getW(i))));
      const eL = (u / .44) ** 2 + ((y + 1.3) / .2) ** 2, lab = (1 - S(.55, 1.0, eL)) * del;
      const ore = S(.92, 1.12, au) * S(-1.05, -.8, y) * (1 - S(.25, .45, y)) * (1 - S(-.45, -.2, w));
      const ue = au - .5, cnt = Math.max(
        .6 * (1 - S(.6, 1.0, (u / .3) ** 2 + ((y + 1.0) / .08) ** 2)) * S(-.1, .15, w),   /* bajo la nariz: el labio superior que la nariz tapa (la columela queda arriba y adelante) */
        .3 * (1 - S(.03, .065, seg(au, y, .3, -.84, .48, -1.33))) * del,   /* surcos nasolabiales */
        .12 * (1 - S(.03, .11, Math.hypot(au - .44, y + 1.3))) * del * (cw ? 0 : 1),   /* comisuras (#229 r3 más suave; no en modelos con huesos en la boca: ahí la comisura real no coincide y quedaba una marca oscura junto a la boca) */
        .5 * (1 - S(.025, .055, Math.abs(y + .125 + .1 * ue * ue))) * (1 - S(.16, .26, Math.abs(ue))) * S(-.3, 0, w),   /* línea húmeda del párpado inferior */
        .22 * (1 - S(.03, .07, Math.abs(y - .22))) * (1 - S(.22, .36, Math.abs(ue))) * S(-.3, 0, w));   /* bajo la ceja */
      out.setXYZW(i, lab, ore, cnt, ue / .25);   /* w: a lo largo de la ceja, hacia afuera, en cuartos de D */
      /* #228f aDk3 = (nariz 0..1 + punta 0..1 sumada encima de 1, mejilla + / mentón −, párpados (subsuperficie), borde húmedo del párpado inferior + / línea de pestañas superior −) */
      const nar = (1 - S(.55, 1.0, (u / .34) ** 2 + ((y + .62) / .42) ** 2)) * S(.02, .22, w), pun = nar * (1 - S(.06, .2, au)) * S(-1.05, -.72, y) * (1 - S(-.72, -.55, y)) * S(.2, .4, w);
      const mej = (1 - S(.5, 1.0, ((au - .62) / .3) ** 2 + ((y + .78) / .32) ** 2)) * del * (1 - nar), men = (1 - S(.5, 1.0, (u / .55) ** 2 + ((y + 1.9) / .42) ** 2)) * S(-.85, -.45, w) * (1 - lab);
      const lid = (1 - S(.6, 1.0, (ue / .3) ** 2 + ((y - .02) / .2) ** 2)) * S(-.3, 0, w);
      const hum = (1 - S(.012, .032, Math.abs(y + .115 + .3 * ue * ue))) * (1 - S(.16, .24, Math.abs(ue))) * S(-.3, 0, w), pes = (1 - S(.014, .034, Math.abs(y - .1 + .7 * ue * ue))) * (1 - S(.17, .25, Math.abs(ue))) * S(-.3, 0, w);
      const narC = nar * (DKR.r4.narCentro + (1 - DKR.r4.narCentro) * S(.12, .26, au));   /* #228g dorso, punta y columela con la mitad del calor (sin nariz quemada); las aletas lo conservan */
      const narX = Math.min(1, narC) + (1 - Math.min(1, narC) + pun) * Math.min(1, pun * 8);   /* sigue la codificación nariz + punta (>1) sin salto en el borde de la punta */
      if (o3) o3.setXYZW(i, narX, mej - men, lid, hum > pes ? hum : -pes); }
    out.needsUpdate = true; if (o3) o3.needsUpdate = true; if (oF) oF.needsUpdate = true; }); }
/* #228d mechones sueltos sobre la cara (tarjetas de pelo que cruzan la frente o cuelgan junto a la boca): se quitan del índice solo los triángulos de pelo
   que quedan delante del plano de los ojos dentro del óvalo de la cara (entre las sienes, de la mitad de la frente al mentón); el resto del peinado no cambia */
/* cobertura del pelo en la textura (alfa promedio de una copia reducida): una tarjeta con un mechón suelto casi no tiene alfa; una tarjeta del peinado sí */
function dkrAlfa(map) { const im = map && map.image; if (!im || !(im.width > 0)) return null; DKR.alfas = DKR.alfas || new WeakMap(); let f = DKR.alfas.get(im); if (f !== undefined) return f; f = null;
  try { const N = 128, cv = document.createElement('canvas'); cv.width = cv.height = N; const x = cv.getContext('2d'); x.drawImage(im, 0, 0, N, N); const d = x.getImageData(0, 0, N, N).data; let opaco = true; for (let i = 3; i < d.length; i += 4) if (d[i] < 250) { opaco = false; break; }
    if (!opaco) { const fy = map.flipY; f = (u, v) => { u -= Math.floor(u); v -= Math.floor(v); if (fy) v = 1 - v; return d[(Math.min(N - 1, Math.floor(v * N)) * N + Math.min(N - 1, Math.floor(u * N))) * 4 + 3] / 255; }; } } catch (e) { f = null; }
  DKR.alfas.set(im, f); return f; }
function dkrPeloCara(F, pieles, pelos) { if (!F || !F.mesh || !pelos.length) return 0; const OJ = []; pieles.forEach(o => (o.geometry.userData.dkOjosC || []).forEach(c => OJ.push(c.clone().applyMatrix4(o.matrixWorld)))); if (OJ.length < 2) return 0;
  const mw = F.mesh.matrixWorld, hc = F.hc.clone().applyMatrix4(mw), up = F.up.clone().transformDirection(mw).normalize(), A = OJ[0], B = OJ.reduce((m, c) => c.distanceTo(A) > m.distanceTo(A) ? c : m, OJ[1]), D = A.distanceTo(B); if (!(D > 0)) return 0;
  const M = A.clone().add(B).multiplyScalar(.5), lat = B.clone().sub(A); lat.addScaledVector(up, -lat.dot(up)).normalize(); const fw = new THREE.Vector3().crossVectors(lat, up).normalize(); if (fw.dot(M.clone().sub(hc)) < 0) fw.negate();
  const v = new THREE.Vector3(), c = new THREE.Vector3(), EA = A.clone().sub(M), EB = B.clone().sub(M); let quit = 0;
  pelos.forEach(o => { const geo = o.geometry, I = geo.index, UV = geo.attributes.uv; if (!I || !UV || geo.userData.dkCara !== undefined) return; const al = dkrAlfa(o.material.map); if (!al) return; const P = geo.attributes.position, src = I.array, keep = [];
    const cob = t => { let s = 0; for (const [a, b] of [[1 / 3, 1 / 3], [.6, .2], [.2, .6], [.2, .2], [.45, .45], [.45, .1], [.1, .45]]) { const i0 = src[t], i1 = src[t + 1], i2 = src[t + 2], cc = 1 - a - b;
      s += al(UV.getX(i0) * a + UV.getX(i1) * b + UV.getX(i2) * cc, UV.getY(i0) * a + UV.getY(i1) * b + UV.getY(i2) * cc); } return s / 7; };
    for (let t = 0; t + 2 < src.length; t += 3) { c.set(0, 0, 0); for (let q = 0; q < 3; q++) c.add(v.fromBufferAttribute(P, src[t + q]).applyMatrix4(o.matrixWorld)); c.multiplyScalar(1 / 3).sub(M);
      const u = c.dot(lat) / D, y = c.dot(up) / D, w = c.dot(fw) / D, au = Math.abs(u);
      const dentro = au < 1.0 && y > -1.9 && y < -.55 && w < .05 && w > -.9;   /* tarjeta metida dentro de la mejilla que asoma junto a la comisura */
      const suelto = !dentro && au < .5 && y > -1.75 && y < .82 && w > .05 && Math.min(c.distanceTo(EA), c.distanceTo(EB)) > D * .42 && cob(t) < .62;   /* mechón ralo delante de la frente, los ojos o la boca (pestañas y cejas, junto a los ojos, se quedan) */
      if (dentro || suelto) { quit++; if (DKR.debug) (DKR.dbgCara = DKR.dbgCara || []).push([dentro ? 'D' : 'S', +u.toFixed(2), +y.toFixed(2), +w.toFixed(2)]); continue; } keep.push(src[t], src[t + 1], src[t + 2]); }
    geo.userData.dkCara = src.length / 3 - keep.length / 3; if (keep.length < src.length && !DKR.soloMedir) geo.setIndex(keep); });
  return quit; }
function dkRostroAAA(root) { if (!root || typeof THREE === 'undefined') return 0; let n = 0;
  try { root.updateMatrixWorld(true); let F = null, best = 0; const pieles = [], pelos = [];
    let ojosAparte = false; root.traverse(o => { if (o.isMesh && /(^|[^a-z])eyes?([^a-z]|$)/i.test(o.name || '') && !/lash|brow/i.test(o.name || '')) ojosAparte = true; });
    root.traverse(o => { if (o.isSkinnedMesh && o.material && !Array.isArray(o.material) && o.geometry && o.geometry.attributes.position && o.geometry.attributes.skinIndex && dkrTipo(o) === 'piel' && o.geometry.attributes.position.count > best) { const f = dkrFrame(o); if (f) { F = f; F.mesh = o; best = o.geometry.attributes.position.count; } } }); if (F) F.ojosAparte = ojosAparte;   /* con malla de ojos aparte no se buscan pares de piezas en el cuerpo */
    root.traverse(o => { if (!o.isMesh || !o.geometry || !o.geometry.attributes.position || !o.material || Array.isArray(o.material)) return; const m = o.material;
    if (!m.isMeshStandardMaterial || /helmet|casco|hardhat|vest|boots|pallet|clipboard|tablet/i.test(o.name || '')) return;
    const tipo = dkrTipo(o); if (tipo === 'lash') { try { dkrLash(o); } catch (e) { } return; } if (!tipo) return;
    if (m.userData.dkRostro && m.userData.dkRostro !== tipo) return;
    try { if (tipo === 'piel') { dkrSkinAttr(o, F); pieles.push(o); } else { dkrHairAttr(o, F); if (!/brow|ceja/i.test((m.name || '') + ' ' + (o.name || ''))) pelos.push(o); if (m.alphaTest > 0) { m.alphaToCoverage = true; m.alphaTest = Math.min(m.alphaTest, .38); } } dkrPatch(m, tipo); n++; } catch (e) { console.warn('[SIM] rostro AAA:', e.message); } });
    try { DKR.cara = (DKR.cara || 0) + dkrPeloCara(F, pieles, pelos); } catch (e) { console.warn('[SIM] rostro AAA:', e.message); }
    try { dkrSombraPelo(F, pieles, pelos); } catch (e) { console.warn('[SIM] rostro AAA:', e.message); }
    try { dkrRasgos(F, pieles); } catch (e) { console.warn('[SIM] rostro AAA:', e.message); }
    try { DKR.casco = (DKR.casco || 0) + dkrCascoPelo(root, F, pelos); } catch (e) { console.warn('[SIM] rostro AAA:', e.message); }   /* #228f */   /* #228d labios, orejas, sombras de contacto y vello de la ceja */
    try { dkExPropio(root); } catch (e) { console.warn('[SIM] expresiones:', e.message); }   /* #229 cada avatar con su material de piel: su gesto no se copia a los demás con el mismo modelo */
    /* las otras mallas que comparten el material (ropa de Mixamo en el mismo atlas) reciben el atributo en cero */
    root.traverse(o => { if (!o.isMesh || !o.material || Array.isArray(o.material) || !o.geometry) return; const t = o.material.userData.dkRostro; if (t === 'piel' && !o.geometry.attributes.aDk) o.geometry.setAttribute('aDk', new THREE.BufferAttribute(new Float32Array(o.geometry.attributes.position.count * 4), 4)); if (t === 'piel' && !o.geometry.attributes.aDk2) o.geometry.setAttribute('aDk2', new THREE.BufferAttribute(new Float32Array(o.geometry.attributes.position.count * 4), 4)); if (t === 'piel' && !o.geometry.attributes.aDk3) o.geometry.setAttribute('aDk3', new THREE.BufferAttribute(new Float32Array(o.geometry.attributes.position.count * 4), 4)); if (t === 'piel' && !o.geometry.attributes.aDkF) o.geometry.setAttribute('aDkF', new THREE.BufferAttribute(new Float32Array(o.geometry.attributes.position.count * 4), 4)); if (t === 'pelo' && !o.geometry.attributes.aDkH) o.geometry.setAttribute('aDkH', new THREE.BufferAttribute(new Float32Array(o.geometry.attributes.position.count * 4), 4)); if (t === 'pelo' && !o.geometry.attributes.aDkS) o.geometry.setAttribute('aDkS', new THREE.BufferAttribute(new Float32Array(o.geometry.attributes.position.count * 2), 2)); });
  } catch (e) { console.warn('[SIM] rostro AAA:', e.message); } DKR.n += n; return n; }

/* ===== Manos realistas (modelo del usuario, assets/models/manos.glb: piel, nudillos y uñas) =====
   Se ligan al esqueleto del avatar (siguen gestos y dedos), la mano original se pliega dentro de la muñeca nueva
   y el tono se toma de la piel del personaje. Solo para avatares sin guantes (los operarios conservan su EPP). */
const mrC = (A, i, j) => j === 0 ? A.getX(i) : j === 1 ? A.getY(i) : j === 2 ? A.getZ(i) : A.getW(i);   /* three r128 no trae getComponent */
const MANOS_R = { p: null, g: null, fr: null, prom: null };
function manosRealesCargar() { if (MANOS_R.p) return MANOS_R.p;
  MANOS_R.p = new Promise(res => { if (!THREE.GLTFLoader) { res(null); return; } const urls = GLTF_AVATAR.urls.map(u => u.replace('operario.glb', 'manos.glb'));
    const t = i => { if (i >= urls.length) { res(null); return; } new THREE.GLTFLoader().load(urls[i], g => { MANOS_R.g = g; res(g); }, undefined, () => t(i + 1)); }; t(0); }); return MANOS_R.p; }
function dkManosReales(root) { return manosRealesCargar().then(g => { if (!g || !root || root.userData.manosR) return; try { root.userData.manosR = 1; manosPoner(root, g); } catch (e) { console.warn('[SIM] manos reales:', e.message); } }); }
/* marco de cada malla de mano: muñeca, punta del dedo medio, lado del pulgar y dorso (las uñas miran a +y en el modelo) */
/* #10 movimiento que trae el modelo ("Flexionar y abrir las manos", 4 s): flexión de cada falange hacia la palma cada 0.1 s, por mano y dedo */
function dkManosMov() { const g = MANOS_R.g; return g && g.scene && g.scene.userData && g.scene.userData.mov || null; }
function manosMarcos(g) { if (MANOS_R.fr) return MANOS_R.fr; const fr = [];
  g.scene.updateMatrixWorld(true); g.scene.traverse(m => { if (!m.isMesh) return; const U = m.userData || {};
    if (U.H && U.tip && U.I1 && U.P1 && U.n && m.geometry.attributes._dkb) {   /* #10 manos con esqueleto propio: marco desde sus huesos (muñeca, punta del medio, índice, meñique y palma) */
      const V = a => new THREE.Vector3().fromArray(a), Hm = V(U.H), Tm = V(U.tip), fwd = Tm.clone().sub(Hm).normalize(), lat = V(U.I1).sub(V(U.P1)); lat.sub(fwd.clone().multiplyScalar(fwd.dot(lat))).normalize();
      const dor = V(U.n).negate(); dor.sub(fwd.clone().multiplyScalar(fwd.dot(dor))).normalize(); fr.push({ m, Hm, Tm, fwd, lat, dor, det: Math.sign(new THREE.Vector3().crossVectors(fwd, lat).dot(dor)), rig: 1 }); return; }
    const P = m.geometry.attributes.position, n = P.count, v = new THREE.Vector3(); let z0 = 1e9, z1 = -1e9;
    for (let i = 0; i < n; i++) { const z = P.getZ(i); if (z < z0) z0 = z; if (z > z1) z1 = z; }
    const L = z1 - z0, ancho = (a, b) => { let x0 = 1e9, x1 = -1e9, cx = 0, cy = 0, k = 0; for (let i = 0; i < n; i++) { const z = P.getZ(i); if (z >= a && z <= b) { const x = P.getX(i); if (x < x0) x0 = x; if (x > x1) x1 = x; cx += x; cy += P.getY(i); k++; } } return { x0, x1, cx: cx / Math.max(1, k), cy: cy / Math.max(1, k), w: x1 - x0 }; };
    const lo = ancho(z0, z0 + L * .1), hi = ancho(z1 - L * .1, z1), u = hi.w > lo.w ? 1 : -1, zc = u > 0 ? z0 : z1, zt = u > 0 ? z1 : z0;
    const zAt = f => zc + u * L * f, wr = ancho(Math.min(zAt(.26), zAt(.32)), Math.max(zAt(.26), zAt(.32))), Hm = new THREE.Vector3(wr.cx, wr.cy, zAt(.29));
    let ti = 0, best = -1e9; for (let i = 0; i < n; i++) { const s = P.getZ(i) * u; if (s > best) { best = s; ti = i; } } const Tm = new THREE.Vector3(P.getX(ti), P.getY(ti), P.getZ(ti));
    const pal = ancho(Math.min(zAt(.38), zAt(.48)), Math.max(zAt(.38), zAt(.48))), pul = ancho(Math.min(zAt(.52), zAt(.68)), Math.max(zAt(.52), zAt(.68))), sT = (pul.x1 - pal.cx) > (pal.cx - pul.x0) ? 1 : -1;
    const fwd = new THREE.Vector3(0, 0, u), lat = new THREE.Vector3(sT, 0, 0), dor = new THREE.Vector3(0, 1, 0);
    fr.push({ m, Hm, Tm, fwd, lat, dor, det: Math.sign(new THREE.Vector3().crossVectors(fwd, lat).dot(dor)) }); });
  MANOS_R.fr = fr; return fr; }
function manosPromTex(img, uvs) { try { const c = document.createElement('canvas'), W = Math.min(256, img.width), H = Math.min(256, img.height); c.width = W; c.height = H; const g = c.getContext('2d'); g.drawImage(img, 0, 0, W, H); const d = g.getImageData(0, 0, W, H).data; let r = 0, gg = 0, b = 0, k = 0;
    const px = (u, v) => { const x = Math.min(W - 1, Math.max(0, Math.floor((u - Math.floor(u)) * W))), y = Math.min(H - 1, Math.max(0, Math.floor((v - Math.floor(v)) * H))), i = (y * W + x) * 4; r += d[i]; gg += d[i + 1]; b += d[i + 2]; k++; };
    if (uvs) uvs.forEach(([u, v]) => px(u, v)); else for (let y = 0; y < H; y += 4) for (let x = 0; x < W; x += 4) { const i = (y * W + x) * 4; if (d[i] + d[i + 1] + d[i + 2] > 60) { r += d[i]; gg += d[i + 1]; b += d[i + 2]; k++; } }
    return k ? [r / k, gg / k, b / k] : null; } catch (e) { return null; } }
function manosPoner(root, g) { root.updateMatrixWorld(true); const FR = manosMarcos(g);
  let body = null, mejor = 0; root.traverse(o => { if (!o.isSkinnedMesh || !o.skeleton) return; const bi = o.skeleton.bones.findIndex(b => /LeftHand$/.test(b.name)); if (bi < 0) return; const SI = o.geometry.attributes.skinIndex, SW = o.geometry.attributes.skinWeight; if (!SI) return; let k = 0; for (let i = 0; i < SI.count; i++) for (let j = 0; j < 4; j++) if (mrC(SI, i, j) === bi && mrC(SW, i, j) > .5) k++; if (k > mejor) { mejor = k; body = o; } });
  if (!body) return; const BI = body.bindMatrix.clone().invert(), sk = body.skeleton, B = sk.bones, idx = re => B.findIndex(b => re.test(b.name)), bind = i => new THREE.Matrix4().copy(sk.boneInverses[i]).invert(), pos = i => new THREE.Vector3().setFromMatrixPosition(bind(i));
  const iHips = idx(/Hips$/), iHead = idx(/Head$/), up = iHips >= 0 && iHead >= 0 ? pos(iHead).sub(pos(iHips)).normalize() : new THREE.Vector3(0, 1, 0);
  const G = body.geometry, SI = G.attributes.skinIndex, SW = G.attributes.skinWeight, PP = G.attributes.position, UV = G.attributes.uv;
  const mapImg = body.material && !Array.isArray(body.material) && body.material.map && body.material.map.image;
  if (!MANOS_R.prom) { let mm = null; g.scene.traverse(o => { if (o.isMesh && !mm) mm = o.material; }); MANOS_R.prom = mm && mm.map && mm.map.image ? manosPromTex(mm.map.image) : null; }
  ['Left', 'Right'].forEach(sd => { const iH = idx(new RegExp(sd + 'Hand$')), iFA = idx(new RegExp(sd + 'ForeArm$')), fing = f => [1, 2, 3, 4].map(k => idx(new RegExp(sd + 'Hand' + f + k + '$'))).filter(i => i >= 0);
    if (iH < 0) return; const H = pos(iH), Mi = fing('Middle'), I1 = idx(new RegExp(sd + 'HandIndex1$')), P1 = idx(new RegExp(sd + 'HandPinky1$')); if (Mi.length < 3 || I1 < 0 || P1 < 0) return;
    let tip = pos(Mi[Mi.length - 1]); if (Mi.length === 3) tip.add(pos(Mi[2]).sub(pos(Mi[1])));
    const fwd = tip.clone().sub(H).normalize(), lat = pos(I1).sub(pos(P1)); lat.sub(fwd.clone().multiplyScalar(fwd.dot(lat))).normalize(); const dor = new THREE.Vector3().crossVectors(fwd, lat); if (dor.dot(up) < 0) dor.negate();
    const det = Math.sign(new THREE.Vector3().crossVectors(fwd, lat).dot(dor)), F = FR.find(f => f.det === det) || FR[0]; if (!F) return;
    const s = tip.distanceTo(H) / F.Tm.distanceTo(F.Hm);
    /* huesos y segmentos para los pesos: palma (mano), dedos (cada falange) y antebrazo */
    const seg = []; const add = (a, b, i) => seg.push([a, b, i]); if (iFA >= 0) add(pos(iFA), H, iFA);
    ['Thumb', 'Index', 'Middle', 'Ring', 'Pinky'].forEach(f => { const ch = fing(f); if (!ch.length) return; add(H, pos(ch[0]), iH); for (let k = 0; k < ch.length; k++) { const a = pos(ch[k]); let b; if (k + 1 < ch.length) b = pos(ch[k + 1]); else { b = a.clone().add(k ? a.clone().sub(pos(ch[k - 1])) : fwd.clone().multiplyScalar(.02)); } if (k + 1 < ch.length || ch.length < 4) add(a, b, ch[k]); } });
    const src = F.m.geometry, RB = F.rig ? src.attributes._dkb : null, RW = RB ? src.attributes._dkw : null;   /* id del modelo: 0 mano, 1-3 pulgar, 4-6 índice, 7-9 medio, 10-12 anular, 13-15 meñique */
    const mapa = [iH]; ['Thumb', 'Index', 'Middle', 'Ring', 'Pinky'].forEach(f => { const ch = fing(f); for (let j = 0; j < 3; j++) mapa.push(ch[Math.min(j, ch.length - 1)] !== undefined ? ch[Math.min(j, ch.length - 1)] : iH); });
    const SP = src.attributes.position, n = SP.count, outP = new Float32Array(n * 3), sI = new Uint16Array(n * 4), sW = new Float32Array(n * 4), v = new THREE.Vector3(), X = new THREE.Vector3(), q = new THREE.Vector3(), ab = new THREE.Vector3();
    for (let i = 0; i < n; i++) { v.fromBufferAttribute(SP, i).sub(F.Hm); const Lm = F.Tm.distanceTo(F.Hm); let a = v.dot(F.fwd), b = v.dot(F.lat), c = v.dot(F.dor); const a0 = a; if (a < 0) { const k = Math.max(.82, 1 + a / Lm * .6); b *= k; c *= k; a = Math.max(a, -.2 * Lm); }   /* el puño del modelo queda corto y dentro de la manga */
      X.copy(H).addScaledVector(fwd, a * s).addScaledVector(lat, b * s).addScaledVector(dor, c * s);
      const d = RB ? null : seg.map(([p0, p1, bi]) => { ab.subVectors(p1, p0); const t = Math.max(0, Math.min(1, q.subVectors(X, p0).dot(ab) / Math.max(1e-9, ab.lengthSq()))); return [q.copy(p0).addScaledVector(ab, t).distanceTo(X), bi]; }).sort((x, y) => x[0] - y[0]);
      if (RB) { const acc = {}; for (let j = 0; j < 4; j++) { const w = mrC(RW, i, j); if (w > 0) { const bi = mapa[mrC(RB, i, j)]; acc[bi] = (acc[bi] || 0) + w; } }   /* pesos del artista, falange por falange */
        if (a0 < 0 && iFA >= 0 && acc[iH]) { const f = Math.min(.5, -a0 / (Lm * .25)) * acc[iH]; acc[iH] -= f; acc[iFA] = (acc[iFA] || 0) + f; }   /* el puño se funde con el antebrazo */
        const L4 = Object.keys(acc).map(k => [+k, acc[k]]).sort((x, y) => y[1] - x[1]).slice(0, 4), tt = L4.reduce((x, y) => x + y[1], 0) || 1; L4.forEach(([bi, w], j) => { sI[i * 4 + j] = bi; sW[i * 4 + j] = w / tt; }); }
      else { let w0 = 1 / Math.pow(d[0][0] + 1e-5, 4), w1 = d[1] && d[1][1] !== d[0][1] ? 1 / Math.pow(d[1][0] + 1e-5, 4) : 0; const t = w0 + w1; sI[i * 4] = d[0][1]; sW[i * 4] = w0 / t; if (w1) { sI[i * 4 + 1] = d[1][1]; sW[i * 4 + 1] = w1 / t; } }
      X.applyMatrix4(BI); outP.set([X.x, X.y, X.z], i * 3); }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(outP, 3)); if (src.attributes.uv) geo.setAttribute('uv', src.attributes.uv); if (src.index) geo.setIndex(src.index); geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(sI, 4)); geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sW, 4)); geo.computeVertexNormals();
    /* pliega la mano original dentro de la muñeca nueva y toma su tono de piel */
    const set = new Set([iH, ...['Thumb', 'Index', 'Middle', 'Ring', 'Pinky'].flatMap(fing)]), Hl = H.clone().applyMatrix4(BI), uvs = [];
    if (!G.userData['manosR' + sd]) { G.userData['manosR' + sd] = 1; for (let i = 0; i < SI.count; i++) { let w = 0; for (let j = 0; j < 4; j++) if (set.has(mrC(SI, i, j))) w += mrC(SW, i, j); if (w > .5) { if (UV && uvs.length < 400) uvs.push([UV.getX(i), UV.getY(i)]); PP.setXYZ(i, Hl.x, Hl.y, Hl.z); SI.setXYZW(i, iH, 0, 0, 0); SW.setXYZW(i, 1, 0, 0, 0); } }
      PP.needsUpdate = SI.needsUpdate = SW.needsUpdate = true; G.userData['manosTono' + sd] = mapImg && uvs.length ? manosPromTex(mapImg, uvs) : null; }
    const mat = F.m.material.clone(); mat.skinning = true; mat.userData.hum = 1; mat.roughness = .55; mat.metalness = 0; const tA = G.userData['manosTono' + sd], tM = MANOS_R.prom; if (tA && tM) mat.color.setRGB(...[0, 1, 2].map(k => Math.min(1.35, Math.max(.45, tA[k] / Math.max(1, tM[k])))));
    const hm = new THREE.SkinnedMesh(geo, mat); hm.name = 'manoReal' + sd; hm.frustumCulled = false; hm.castShadow = true; hm.receiveShadow = true; body.parent.add(hm); hm.position.copy(body.position); hm.quaternion.copy(body.quaternion); hm.scale.copy(body.scale); hm.updateMatrixWorld(true); hm.bind(sk, body.bindMatrix); }); }
/* #229 Expresiones faciales y microexpresiones según el perfil y el ánimo de la escena (todos los avatares, también Ricardo, Ana y los peatones,
   que no traen huesos en la cara). La piel se deforma en el shader con campos suaves ubicados por las proporciones del rostro (distancia entre ojos):
   comisuras y pómulos (sonrisa por lado), cejas por lado, entrecejo (subir o fruncir), comisuras hacia abajo, ojos entrecerrados, labios apretados y boca de lado.
   La normal se recalcula con el mismo campo (el pómulo que sube recibe la luz) y los pliegues del gesto se oscurecen (surco nasolabial, patas de gallo, entrecejo).
   Cada personaje tiene su firma (sonrisa de lado de Ricardo, timidez de Ana, ceja escéptica de Mario, empatía de Laura…), el ánimo de la escena se suma encima,
   y cada pocos segundos aparece una microexpresión propia; todo con transiciones suaves (sube rápido, baja despacio) y asimetría natural. Todo local. */
const DKX_GLSL = `attribute vec4 aDkF;
uniform vec4 dkExA;
uniform vec4 dkExB;
uniform vec4 dkExC;
uniform vec4 dkFrL;
uniform vec4 dkFrU;
uniform vec4 dkFrF;
uniform vec4 dkOj0;
uniform vec4 dkOj1;
uniform vec4 dkMir;
uniform vec4 dkVer;
varying float vDkX;
varying vec4 vDkP;
float dkExPliegue = 0.0;
bool dkExHecho = false;
vec3 dkExD0 = vec3(0.0);
float dkXg(vec2 d) { float q = clamp(1.0 - dot(d, d), 0.0, 1.0); return q * q; }
float dkXseg(vec2 p, vec2 a, vec2 b) { vec2 ab = b - a; float t = clamp(dot(p - a, ab) / dot(ab, ab), 0.0, 1.0); return length(p - a - ab * t); }
/* r2: la boca está a casi una distancia entre ojos bajo la línea de los ojos (medido en Ricardo, Ana y Laura) */
#define DKX_YB -.95
/* r3: peso de la comisura: crece del centro de la boca a la esquina y se apaga en la mejilla; así la línea de los labios se inclina (sonrisa de lado legible) en vez de subir todo el labio */
float dkXcom(float au, float yb) { return smoothstep(.04, .4, au) * (1.0 - smoothstep(.52, .92, au)) * dkXg(vec2(0.0, yb / .34)); }
vec3 dkXcampo(vec3 p, out float cr) {
  vec3 d = vec3(0.0); cr = 0.0; float ax = abs(p.x), sx = p.x < 0.0 ? -1.0 : 1.0, yb = p.y - DKX_YB;
  for (int i = 0; i < 2; i++) {
    float sg = i == 0 ? 1.0 : -1.0, sm = i == 0 ? dkExA.x : dkExA.y, br = i == 0 ? dkExA.z : dkExA.w, lado = smoothstep(-.12, .12, p.x * sg), au = p.x * sg;
    float wc = dkXcom(au, yb) * lado, wk = dkXg(vec2((au - .56) / .34, (p.y + .55) / .3)) * lado, ws = dkXg(vec2((au - .5) / .3, (p.y + .2) / .13)) * lado, wpa = dkXg(vec2((au - .5) / .3, (p.y - .12) / .1)) * lado, pa = i == 0 ? dkExC.z : dkExC.w;
    float wu = dkXg(vec2((au - .22) / .26, (yb - .12) / .12)) * lado;
    float smp = max(sm, 0.0), smn = min(sm, 0.0);
    /* sonrisa: comisura arriba y afuera, pómulo arriba y al frente, párpado inferior arriba; el labio superior del mismo lado acompaña */
    d += smp * (wc * vec3(.1 * sg, .24, -.06) + wk * vec3(.025 * sg, .08, .045) + ws * vec3(0.0, .05, .012) + wu * vec3(.02 * sg, .025, 0.0)) + smn * wc * vec3(-.02 * sg, .13, 0.0);
    cr += smp * (1.0 - smoothstep(.02, .08, dkXseg(vec2(au, p.y), vec2(.27, -.62), vec2(.52, -1.12)))) * smoothstep(-.35, 0.0, p.z) * .95;   /* surco nasolabial */
    cr += smp * dkXg(vec2((au - .47) / .1, yb / .1)) * .22;   /* hoyuelo en la comisura que sube */
    cr += smp * dkXg(vec2((au - .9) / .12, (p.y - .02) / .16)) * .3;   /* patas de gallo */
    d += pa * wpa * vec3(0.0, -.12, .012);   /* párpado superior caído (entornado) de este lado */
    cr += max(pa, 0.0) * wpa * .2;
    float wb = smoothstep(.1, .26, p.y) * (1.0 - smoothstep(.7, 1.2, p.y)) * (1.0 - smoothstep(.95, 1.3, au)) * lado;
    d += br * wb * vec3(0.0, br > 0.0 ? .14 : .1, br > 0.0 ? -.006 : .02);
    cr += max(br, 0.0) * wb * smoothstep(.55, .7, p.y) * (.5 + .5 * sin(p.y * 46.0)) * .22;
  }
  float wi = smoothstep(.08, .24, p.y) * (1.0 - smoothstep(.6, 1.05, p.y)) * (1.0 - smoothstep(.16, .6, ax));
  d += dkExB.x * wi * vec3(-.02 * sx, .12, 0.0);
  cr += max(dkExB.x, 0.0) * (1.0 - smoothstep(.5, .7, ax)) * smoothstep(.62, .78, p.y) * (1.0 - smoothstep(1.1, 1.3, p.y)) * (.5 + .5 * sin(p.y * 40.0)) * .3;   /* frente: arrugas al subir el entrecejo */
  float wp = smoothstep(.06, .22, p.y) * (1.0 - smoothstep(.6, 1.0, p.y)) * (1.0 - smoothstep(.28, .78, ax));
  d += dkExB.y * wp * vec3(-.05 * sx, -.09, .02);
  cr += max(dkExB.y, 0.0) * (1.0 - smoothstep(.012, .045, abs(ax - .09))) * smoothstep(.12, .26, p.y) * (1.0 - smoothstep(.42, .58, p.y)) * .6;
  d += dkExB.z * dkXcom(ax, yb) * vec3(.012 * sx, -.14, 0.0);
  d += dkExB.w * dkXg(vec2((ax - .5) / .3, (p.y + .2) / .13)) * vec3(0.0, .045, .012);
  cr += max(dkExB.w, 0.0) * dkXg(vec2((ax - .5) / .3, (p.y + .3) / .06)) * .25;
  float wl = dkXg(vec2(p.x / .5, yb / .22)), lb = clamp(yb / .06, -1.0, 1.0);
  d += dkExC.x * wl * vec3(-.05 * p.x, -.04 * lb, -.03);   /* labios apretados y metidos */
  d += dkExC.y * dkXg(vec2(p.x / .75, yb / .36)) * vec3(.08, 0.0, 0.0);
  /* #241 mandíbula al hablar en modelos sin hueso de mandíbula (Ricardo, Ana, operarios): el labio inferior y el mentón bajan y se van un poco atrás,
     como al girar la mandíbula; el labio superior y las mejillas altas se quedan. dkVer.z = apertura (0-1) */
  if (dkVer.z > 0.0) { float wj = (1.0 - smoothstep(-.07, .01, yb)) * (1.0 - smoothstep(.45, 1.0, ax)) * smoothstep(-2.1, -1.7, p.y);
    d += dkVer.z * wj * vec3(-.04 * p.x, -.14, -.04); }
  return d * smoothstep(-.5, -.15, p.z);
}
/* de lejos el gesto se exagera un poco (a 3-5 m la personalidad se reconoce; de cerca no se deforma de más) */
float dkExLejos() { return 1.0 + .7 * smoothstep(1.1, 4.5, length((modelViewMatrix * vec4(position, 1.0)).xyz)); }
/* r3 mirada propia del perfil: el globo del ojo (vértices marcados como ojo en aDk.y) gira sobre su centro; x = hacia la izquierda del personaje, y = hacia abajo (rad) */
/* #230 e: giro propio de cada ojo (convergencia hacia lo que mira, dkVer) */
mat3 dkOjoM(float e) { float cy = cos(dkMir.x + e), sy = sin(dkMir.x + e), cp = cos(dkMir.y), sp = sin(dkMir.y); mat3 B = mat3(dkFrL.xyz, dkFrU.xyz, dkFrF.xyz);
  mat3 Bt = mat3(B[0].x, B[1].x, B[2].x, B[0].y, B[1].y, B[2].y, B[0].z, B[1].z, B[2].z);
  return B * mat3(cy, 0.0, -sy, 0.0, 1.0, 0.0, sy, 0.0, cy) * mat3(1.0, 0.0, 0.0, 0.0, cp, sp, 0.0, -sp, cp) * Bt; }
bool dkEsOjo() { return aDk.y > .5 && dkOj0.w > 0.0 && abs(dkMir.x) + abs(dkMir.y) + abs(dkMir.z) + abs(dkVer.x) + abs(dkVer.y) > 1e-4; }
float dkOjoE(vec3 q) { return distance(q, dkOj0.xyz) < distance(q, dkOj1.xyz) ? dkVer.x : dkVer.y; }
/* ojos más grandes por perfil (dkMir.z): el globo y su párpado crecen juntos desde el centro del ojo; se apaga hacia la ceja y la mejilla */
vec3 dkXojoG(vec3 p) { vec3 d = vec3(0.0); if (dkMir.z == 0.0) return d; for (int i = 0; i < 2; i++) { vec2 v = p.xy - vec2(i == 0 ? .5 : -.5, 0.0); d.xy += v * (1.0 - smoothstep(.3, .55, length(v))); } return d * dkMir.z * smoothstep(-.5, -.15, p.z); }
vec3 dkOjoPos(vec3 q) { if (!dkEsOjo()) return q; vec3 c = distance(q, dkOj0.xyz) < distance(q, dkOj1.xyz) ? dkOj0.xyz : dkOj1.xyz; vec3 r = q - c; if (length(r) > .45 * distance(dkOj0.xyz, dkOj1.xyz)) return q;   /* #230 r2 solo el globo: un vértice marcado como ojo lejos de los centros (otra malla, otras unidades) ya no sale disparado */ r += (dkFrL.xyz * dot(r, dkFrL.xyz) + dkFrU.xyz * dot(r, dkFrU.xyz)) * dkMir.z; return c + dkOjoM(dkOjoE(q)) * r; }   /* crece a lo ancho y a lo alto, no hacia el frente (no atraviesa el párpado) */
vec3 dkExNormal(vec3 n) {
  dkExHecho = true; if (dkEsOjo() && min(distance(position, dkOj0.xyz), distance(position, dkOj1.xyz)) <= .45 * distance(dkOj0.xyz, dkOj1.xyz)) return dkOjoM(dkOjoE(position)) * n;
  if (aDkF.w > 0.0) dkExD0 = dkXojoG(aDkF.xyz) * aDkF.w;
  if (aDkF.w <= 0.0 || dot(abs(dkExA) + abs(dkExB) + abs(dkExC), vec4(1.0)) + abs(dkVer.z) < 1e-4) return n;
  vec3 L = dkFrL.xyz, Up = dkFrU.xyz, F = dkFrF.xyz, p = aDkF.xyz; float c0, c1, k = aDkF.w * dkExLejos();
  dkExD0 += dkXcampo(p, c0) * k; dkExPliegue = c0 * aDkF.w;
  vec3 nf = vec3(dot(n, L), dot(n, Up), dot(n, F)); float e = .015, s0 = dot(dkExD0, nf);
  vec3 g = (vec3(dot(dkXcampo(p + vec3(e, 0.0, 0.0), c1), nf), dot(dkXcampo(p + vec3(0.0, e, 0.0), c1), nf), dot(dkXcampo(p + vec3(0.0, 0.0, e), c1), nf)) * k - s0) / e;
  vec3 nf2 = nf - g; if (dot(nf2, nf2) < 1e-8) return n; nf2 = normalize(nf2) * length(nf);
  return n - (L * nf.x + Up * nf.y + F * nf.z) + (L * nf2.x + Up * nf2.y + F * nf2.z);
}
vec3 dkExDesp() { if (!dkExHecho) dkExNormal(vec3(0.0, 0.0, 1.0)); if (dkEsOjo()) return dkOjoPos(position) - position; return (dkFrL.xyz * dkExD0.x + dkFrU.xyz * dkExD0.y + dkFrF.xyz * dkExD0.z) * dkFrL.w; }
`;
function dkExU(M) { if (M.dkExU && !M.dkExU.v) M.dkExU.v = { value: new THREE.Vector4() }; return M.dkExU || (M.dkExU = { v: { value: new THREE.Vector4() }, a: { value: new THREE.Vector4() }, b: { value: new THREE.Vector4() }, c: { value: new THREE.Vector4() }, l: { value: new THREE.Vector4(1, 0, 0, 0) }, u: { value: new THREE.Vector4(0, 1, 0, 0) }, f: { value: new THREE.Vector4(0, 0, 1, 0) }, o0: { value: new THREE.Vector4() }, o1: { value: new THREE.Vector4() }, m: { value: new THREE.Vector4() } }); }
/* el material de piel se copia para cada avatar (mismo programa de GPU): así el gesto de uno no aparece en otro con el mismo modelo */
function dkExPropio(root) { const M = new Map(); root.traverse(o => { if (!o.isMesh || !o.material || Array.isArray(o.material) || o.material.userData.dkRostro !== 'piel' || !o.geometry || !o.geometry.userData.dkExFr || o.material.dkExDe) return;
  const m = o.material; let c = M.get(m); if (!c) { c = m.clone(); c.onBeforeCompile = m.onBeforeCompile; c.customProgramCacheKey = m.customProgramCacheKey; c.dkExDe = m; M.set(m, c); } o.material = c; }); return M.size; }
/* Perfil de expresión por personaje (un solo lugar). Canales: smL/smR sonrisa por lado (negativo: comisura abajo), bL/bR ceja por lado (negativo: baja),
   inn entrecejo hacia arriba (preocupación, timidez, empatía), pin fruncir, fro comisuras abajo, squ ojos entrecerrados (pómulos), pre labios apretados y metidos, des boca de lado,
   parL/parR párpado superior caído por lado (mirada entornada).
   base: gesto en reposo · lim: límites por canal que el ánimo de la escena no rebasa (el ánimo no pisa el perfil: Ricardo nunca sube el entrecejo)
   cab: cabeza (x: + agacha / - mentón arriba, z: ladeo; habla: x al hablar; inicio: x extra los primeros segundos; hacia: ladea hacia quien le habla)
   lado: desvío fijo por lado (b: ceja, s: comisura; + sube la izquierda) para que ninguna cara sea un espejo · amp: amplitud del ánimo y las reacciones · dom: lado dominante del gesto de un lado · asim: cuánto sube el otro lado (1 = simétrico)
   cada: segundos entre microexpresiones [mín, máx] · micro: [canales, duración en s] · habla: cejas al ritmo de la voz · esc: gesto al escuchar
   mir (r3): mirada propia de los ojos (x: hacia su izquierda, y: hacia abajo, rad; sube: [cada s, dura s] levanta la vista un instante; sigue: cuánto busca a quien le habla) · cab.y: desvío de la cabeza */
const DKX_PERFIL = {
  ricardo: { base: { smR: .72, smL: -.14, bL: .1, bR: -.3, inn: -.5, pin: .06, pre: .04, parR: .55, parL: .1 }, amp: 1, dom: 'R', asim: .3, cada: [3, 6.5], habla: .9, esc: { pin: .05, smR: .1, bL: .08 },
    lim: { inn: [-1, -.3], smL: [-1, .3], smR: [.45, .85], parR: [.3, 1] }, cab: { x: -.08, z: .05, habla: -.04 }, mir: { y: .07 }, lado: { b: -.06, s: .05 },
    micro: [[{ smR: .3, bR: .2, parR: .15 }, 1.3], [{ bL: .3, bR: .35 }, .55], [{ pre: .35, des: -.25, smR: .15 }, 1.0]] },
  ana: { base: { inn: .08, pre: 0, smL: .18, smR: .1, fro: -.08, parL: .3, parR: .32, bL: .05, bR: .03 }, lab: .55, amp: .7, dom: 'L', asim: .7, cada: [3.5, 7], habla: .45, esc: { inn: .15, smL: .08, smR: .04 },
    lim: { smL: [-1, .6], smR: [-1, .45], inn: [-1, .8] }, cab: { x: .05, y: -.08, z: -.08, habla: .03, inicio: .06 }, mir: { x: -.05, y: .1, sube: [6.5, 1.1], sigue: .5 }, lado: { b: .05, s: .04 },
    micro: [[{ smL: .3, smR: .18, inn: .15, pre: -.25 }, 1.5], [{ pre: .35, inn: .2 }, .9], [{ inn: .3, bL: .1, bR: .1 }, .8]] },
  tono: { base: { smL: .4, smR: .46, squ: .25, bL: .15, bR: .2 }, amp: 1.2, dom: 'R', asim: .9, cada: [2.5, 5], habla: 1.3, esc: { smL: .12, smR: .14 }, cab: { z: .06 }, lado: { b: .05, s: .05 },
    micro: [[{ smL: .6, smR: .65, squ: .45 }, 1.3], [{ bL: .5, bR: .55 }, .5], [{ smR: .4, bR: .4, des: .2 }, .9]] },
  luis: { base: { pre: .25, inn: .06, parL: .15, parR: .15 }, amp: .5, dom: 'R', asim: .85, cada: [5, 9], habla: .35, esc: { pre: .1 }, cab: { x: .04 }, micro: [[{ smL: .15, smR: .18 }, 1.2], [{ pre: .3 }, 1.0]] },
  paty: { base: { smR: .3, smL: .06, pin: .2, bL: .12, bR: -.05 }, amp: .9, dom: 'R', asim: .5, cada: [3, 6], habla: 1.1, esc: { pin: .12 }, cab: { x: -.04 }, lado: { b: -.05, s: .04 }, micro: [[{ smR: .35, squ: .2 }, 1.0], [{ bL: .35, pin: .15 }, .8]] },
  karla: { base: { inn: .4, pre: .3 }, amp: .9, dom: 'L', asim: .8, cada: [1.8, 3.6], habla: .8, esc: { inn: .15 }, cab: { z: -.04 }, micro: [[{ smL: .35, smR: .3, inn: .2 }, .6], [{ inn: .45, bL: .15, bR: .15 }, .5], [{ pre: .45 }, .6]] },
  raul: { base: { pin: .3, pre: .25, parL: .15, parR: .15 }, amp: .6, dom: 'R', asim: .8, cada: [5, 9], habla: .5, esc: { pin: .1, bR: .1 }, cab: { x: -.03 }, micro: [[{ bL: .28, bR: .3 }, .8], [{ smR: .2, smL: .12 }, 1.2]] },
  jorge: { base: { pin: .18, inn: .12, pre: .2 }, amp: .8, dom: 'R', asim: .7, cada: [2.2, 4.5], habla: .8, esc: { pin: .1 }, micro: [[{ smL: .2, smR: .25, pre: .2 }, .6], [{ inn: .3 }, .5]] },
  mario: { base: { bL: .75, bR: -.22, pin: .12, smR: .2, pre: .16, des: .22, parR: .3, parL: -.05 }, amp: .9, dom: 'L', asim: .3, cada: [3, 6], habla: .8, esc: { bL: .2, pin: .1 },
    lim: { inn: [-1, .15] }, cab: { x: -.03, z: -.1 }, mir: { y: .06 }, lado: { b: .08, s: .06 }, micro: [[{ bL: .35, bR: -.1, des: .2 }, 1.1], [{ smR: .3, pre: .2 }, 1.0], [{ pin: .3, parR: .2 }, .9]] },
  diego: { base: { pre: .18, parL: .1, parR: .1 }, amp: .35, dom: 'R', asim: .9, cada: [7, 12], habla: .25, esc: {}, micro: [[{ bL: .15, bR: .15 }, .6]] },
  laura: { base: { inn: .34, smL: .5, smR: .44, squ: .3, pre: 0, bL: .1, bR: .04, fro: -.2 }, amp: .9, dom: 'L', asim: .9, cada: [3, 6], habla: .7, esc: { inn: .18, smL: .14, smR: .12 },
    lim: { fro: [-1, -.1], smL: [.4, .6], smR: [.35, .55], inn: [-1, .42], pre: [-1, .06] }, cab: { x: .03, z: .13 }, mir: { y: -.02 }, lado: { b: .05, s: 0 }, micro: [[{ smL: .45, smR: .4, squ: .3, inn: .1 }, 1.5], [{ inn: .35, smL: .15, smR: .15 }, 1.1]] },
  mariana: { base: { smL: .52, smR: .46, squ: .28, bL: .12 }, amp: 1, dom: 'L', asim: .9, cada: [2.8, 5.5], habla: 1, esc: { smL: .12, smR: .1 }, cab: { z: .06 }, micro: [[{ smL: .65, smR: .6, squ: .4 }, 1.2], [{ bL: .35, bR: .25 }, .6]] },
  sandra: { base: { pre: .25, smR: .14, pin: .12 }, amp: .7, dom: 'R', asim: .6, cada: [3.5, 7], habla: .7, esc: { pre: .1 }, micro: [[{ smR: .3, smL: .15 }, 1.0], [{ bL: .25, bR: .25, pre: .2 }, .7]] },
  pedro: { base: { pre: -.1, bL: .05, parL: .15, parR: .2 }, amp: .6, dom: 'R', asim: .8, cada: [4, 8], habla: .5, esc: {}, micro: [[{ bL: .25, bR: .2 }, .9], [{ smR: .2 }, .8]] },
  rosa: { base: { inn: .34, pin: .1, pre: .2 }, amp: .8, dom: 'L', asim: .85, cada: [3, 6], habla: .6, esc: { inn: .1 }, micro: [[{ inn: .45, bL: .1, bR: .1 }, .8], [{ smL: .25, smR: .2 }, 1.0]] },
  joel: { base: { smL: .2, smR: .24, squ: .12 }, amp: .6, dom: 'R', asim: .9, cada: [4, 8], habla: .5, esc: { smL: .08, smR: .08 }, micro: [[{ smL: .3, smR: .35, squ: .2 }, 1.4]] },
  neutro: { base: {}, amp: .7, dom: 'R', asim: .85, cada: [4, 8], habla: .6, esc: { inn: .08 }, micro: [[{ smL: .2, smR: .22 }, 1.0], [{ bL: .2, bR: .2 }, .6]] }
};
const DKX_MODELO = { operario: 'ricardo', operario_lod: 'ricardo', operaria: 'ana', operario2: 'tono', operario3: 'luis', operaria2: 'paty', operaria3: 'karla', 'gerente-chaleco': 'raul', 'gerente-sentado': 'raul',
  oficina_hombre: 'jorge', oficina_hombre2: 'mario', oficina_hombre3: 'diego', oficina_mujer: 'laura', oficina_mujer2: 'mariana', oficina_mujer3: 'sandra',
  'trabajador-transpaleta': 'pedro', 'trabajadora-portapapeles': 'rosa', 'trabajador-construccion': 'joel' };
/* #230 Mirada y parpadeo por perfil (AAA «mirada», un solo lugar; lo leen dkExpr, parpadeo y el rostro de oficina del Dojo).
   parp: [cada mín s, cada máx s, duración s, prob. de parpadeo doble] (al hablar, 25 % más seguido) · sac: [cada mín s, cada máx s, amplitud rad] sacadas
   pequeñas entre los ojos y la boca de quien mira · piensa: [x, y] rad hacia dónde desvía los ojos al pensar (x + su izquierda, y + abajo).
   Karla parpadea y mueve los ojos mucho más (nerviosa); Ricardo y Diego sostienen la mirada; Ana piensa mirando al piso.
   r2: pes = párpado superior más caído (Ricardo seguro, Ana tímida) · atiende = en reposo voltea a ver al compañero (Ana, cabizbaja: baja) · vist = multiplica el tiempo entre vistazos en reposo (Ricardo sostiene el contacto visual más que Ana). */
const DKP_MIRA = { neutro: { parp: [2.2, 5.5, .16, .15], sac: [.6, 2.2, .03], piensa: [.22, -.12] },
  ricardo: { parp: [3, 5.5, .18, .06], sac: [1.2, 3, .02], piensa: [.26, -.17], pes: .14, vist: 1.7 }, ana: { parp: [1.8, 4.2, .19, .22], sac: [.5, 1.6, .035], piensa: [-.24, .1], pes: .1, atiende: .9, baja: .08, vist: .8 },
  tono: { parp: [2, 4.5, .15, .15], sac: [.5, 1.6, .04], piensa: [.28, -.1] }, luis: { parp: [3.2, 5.5, .2, .05], sac: [1.5, 3.5, .015], piensa: [-.1, .18] },
  paty: { parp: [2.4, 5, .14, .08], sac: [.9, 2.4, .025], piensa: [.2, -.08] }, karla: { parp: [.8, 2.2, .12, .35], sac: [.25, .8, .05], piensa: [-.26, .06], atiende: .35, vist: .5 },
  raul: { parp: [3.2, 5.5, .2, .05], sac: [1.4, 3.2, .018], piensa: [.12, -.2] }, jorge: { parp: [1.6, 3.6, .13, .2], sac: [.4, 1.2, .04], piensa: [-.3, .12], vist: .7 },
  mario: { parp: [2.6, 5.2, .17, .1], sac: [.9, 2.4, .025], piensa: [.22, -.14] }, diego: { parp: [3.8, 5.5, .15, .02], sac: [1.8, 4, .012], piensa: [.08, -.06], vist: 1.8 },
  laura: { parp: [2.2, 4.6, .17, .12], sac: [.7, 1.8, .03], piensa: [-.18, -.1] }, mariana: { parp: [2.2, 4.8, .16, .1], sac: [.7, 1.8, .03], piensa: [.2, -.12] },
  sandra: { parp: [2.6, 5, .15, .08], sac: [.9, 2.2, .025], piensa: [-.15, .14] }, pedro: { parp: [2.4, 5.5, .17, .1], sac: [.6, 1.8, .04], piensa: [.3, .15] },
  rosa: { parp: [2, 4.4, .15, .15], sac: [.4, 1.2, .04], piensa: [-.2, .1] }, joel: { parp: [3, 5.5, .19, .08], sac: [1, 2.6, .02], piensa: [.15, -.08] } };
const DKP_GAN = .5;   /* giro del globo en el shader por radián real (ver dkExpr) */
function dkMiraPerfil(av) { const q = (av && av.dkx && av.dkx.quien) || (av && av.modelo ? dkExQuien(av) : 'neutro'); return DKP_MIRA[q] || DKP_MIRA.neutro; }
/* siguiente parpadeo según el perfil: [intervalo s, duración s, doble] (neutro = ritmo de #217: 2,2–5,5 s; hablando 1,6–4 s) */
function dkParpSig(av, hablando, r) { const M = dkMiraPerfil(av), p = M.parp, neutro = M === DKP_MIRA.neutro; r = r === undefined ? Math.random() : r;
  const lo = hablando ? (neutro ? 1.6 : p[0] * .75) : p[0], hi = hablando ? (neutro ? 4 : p[1] * .75) : p[1]; return [lo + r * (hi - lo), p[2], p[3]]; }
/* calibración de la mirada: centro entre los ojos y ejes de la cara (izquierda, arriba, frente) en el espacio del hueso de la cabeza, a partir de la malla en reposo */
function dkMiraCal(av) { if (!av || !av.obj) return null; if (av.dkMc && av.dkMc.obj === av.obj && !(av.dkMc.nada && ++av.dkMc.n > 90)) return av.dkMc.nada ? null : av.dkMc; av.dkMc = { obj: av.obj, nada: true, n: 0 }; const head = av.bones && av.bones.head; if (!head) return null;   /* sin ojos medibles queda anotado: no se vuelve a buscar cada cuadro */
  try { let m = null; av.obj.traverse(o => { if (!m && o.isSkinnedMesh && o.skeleton && o.geometry && o.geometry.userData.dkExOjos && o.geometry.userData.dkExFr) m = o; }); if (!m) return null;
    const hi = m.skeleton.bones.indexOf(head); if (hi < 0) return null; const K = m.skeleton.boneInverses[hi].clone().multiply(m.bindMatrix), K3 = new THREE.Matrix3().setFromMatrix4(K), U = m.geometry.userData, O = U.dkExOjos, F = U.dkExFr;
    const e0 = O[0].clone().applyMatrix4(K), e1 = O[1].clone().applyMatrix4(K), L = F[0].clone().applyMatrix3(K3).normalize(), Up = F[1].clone().applyMatrix3(K3).normalize(), Fw = F[2].clone().applyMatrix3(K3).normalize();
    av.dkMc = { obj: av.obj, head, Q: e0.clone().add(e1).multiplyScalar(.5), L, U: Up, F: Fw, ipd: e0.distanceTo(e1), lado0: Math.sign(e0.clone().sub(e1).dot(L)) || 1 }; } catch (e) { return null; } return av.dkMc.nada ? null : av.dkMc; }
/* ángulo de los ojos hacia un punto del mundo, medido desde los ojos y con la cabeza como está en este cuadro: x + su izquierda, y + abajo (rad); d = distancia (m) */
function dkMirarA(av, p) { const C = dkMiraCal(av); if (!C || !p) return null; const h = C.head; h.updateMatrixWorld(false); const s = new THREE.Vector3().setFromMatrixScale(h.matrixWorld).x || 1;
  const d = p.clone().applyMatrix4(h.matrixWorld.clone().invert()).sub(C.Q), x = d.dot(C.L), y = d.dot(C.U), z = d.dot(C.F); if (z <= 1e-6 && Math.abs(x) < 1e-6) return null;
  return { x: Math.atan2(x, Math.max(1e-6, z)), y: Math.atan2(-y, Math.hypot(x, z)), d: d.length() * s, ipd: C.ipd * s }; }
/* punto medio entre los ojos en el mundo (para que otro personaje mire a los ojos, no al hueso de la cabeza) */
function dkOjosMundo(av) { const C = dkMiraCal(av); if (!C) return null; C.head.updateMatrixWorld(false); return C.Q.clone().applyMatrix4(C.head.matrixWorld); }
/* ánimo de la escena (texto libre, p. ej. P[k].mood del Dojo) → gesto */
const DKX_ANIMO = [[/humill|defensiv|molest|enoj|traicion|castig|frustr/i, { pin: .7, fro: .45, pre: .35, smL: -.08, smR: -.08 }],
  [/miedo|nervios|tens|preocup|callad|incómod|incomod/i, { inn: .6, pre: .35, fro: .12 }],
  [/satisf|confiad|convenc|ganó|comprometid|orgull|seguro|interes/i, { smL: .32, smR: .32, squ: .22 }],
  [/reflexiv|escuch|tranquil|calm/i, { inn: .14, smL: .1, smR: .1, pre: .1 }]];
/* reacciones (#221 microexpresiones de reacción) → gesto */
const DKX_REAC = { molestia: { pin: .8, fro: .45, pre: .3, bL: -.1, bR: -.1 }, 'agrado': { smL: .6, smR: .6, squ: .35, inn: .15 }, 'interés': { dom: .5, inn: .2 } };
const DKX_N = { n: 0 }, DKX_CANALES = ['smL', 'smR', 'bL', 'bR', 'inn', 'pin', 'fro', 'squ', 'pre', 'des', 'parL', 'parR'];
function dkExQuien(av) { const f = String(av && av.modelo || '').split('/').pop().split('?')[0].replace(/\.glb$/i, ''); return DKX_MODELO[f] || 'neutro'; }
/* suma un gesto al objetivo; «dom» va a la ceja del lado dominante; la sonrisa simétrica se reparte según la asimetría del personaje */
function dkExSumar(T, G, k, P) { if (!G) return; for (const c in G) { const v = G[c] * k; if (c === 'dom') { T[P.dom === 'L' ? 'bL' : 'bR'] += v; continue; } T[c] = (T[c] || 0) + v; } }
function dkExAsim(T, P, desde) { const d = P.dom === 'L' ? 'smL' : 'smR', o = P.dom === 'L' ? 'smR' : 'smL', s = Math.min(T[d] - desde[d], T[o] - desde[o]); if (s > 0) T[o] -= s * (1 - P.asim); }
function dkExpr(av, t, dt, ctx) { if (!av || !av.obj) return null; ctx = ctx || {};
  let X = av.dkx; if (!X) { const quien = ctx.quien || dkExQuien(av), P = DKX_PERFIL[quien] || DKX_PERFIL.neutro, ph = [];
    /* azar propio (no toca Math.random: el resto de la escena no cambia) */ let h = 2166136261 ^ (DKX_N.n++ * 7919); for (const ch of quien) h = Math.imul(h ^ ch.charCodeAt(0), 16777619); const rnd = () => { h = (Math.imul(h, 1664525) + 1013904223) >>> 0; return h / 4294967296; };
    for (let i = 0; i < 30; i++) ph.push(rnd() * 6.28);
    X = av.dkx = { quien, P, rnd, ch: Object.fromEntries(DKX_CANALES.map(c => [c, (P.base[c] || 0)])), ph, t: t, t0: t, cab: { x: 0, y: 0, z: 0 }, ev: null, next: t + P.cada[0] * (.4 + rnd() * .6), n: 0, mallas: null, max: 0 }; }
  if (ctx.quien && ctx.quien !== X.quien && DKX_PERFIL[ctx.quien]) { X.quien = ctx.quien; X.P = DKX_PERFIL[ctx.quien]; }
  if (dt == null) dt = t - X.t; X.t = t; dt = Math.max(0, Math.min(.1, dt || 0)); const P = X.P, T = {}; DKX_CANALES.forEach(c => { T[c] = P.base[c] || 0; });
  /* desvío fijo por lado: ninguna cara es un espejo perfecto */
  if (P.lado) { T.bL += P.lado.b || 0; T.bR -= P.lado.b || 0; T.smL += P.lado.s || 0; T.smR -= P.lado.s || 0; }
  /* ánimo de la escena encima de la firma del personaje (r2: la firma se conserva entera; el ánimo se suma con 60 % y los límites del perfil lo acotan) */
  const an = ctx.animo && DKX_ANIMO.find(([re]) => re.test(String(ctx.animo))); if (an) { const d0 = Object.assign({}, T); const G = (window.DK_SIN_CENO && /miedo|nervios|tens|preocup/i.test(String(ctx.animo))) ? { inn: .2, pre: .1 } : an[1]; dkExSumar(T, G, P.amp * .6, P); dkExAsim(T, P, d0); }
  /* reacción a lo que se le dice (#221) */
  if (ctx.reaccion && DKX_REAC[ctx.reaccion]) { const d0 = Object.assign({}, T), k = ctx.reaccionK === undefined ? 1 : ctx.reaccionK; dkExSumar(T, DKX_REAC[ctx.reaccion], P.amp * k, P); dkExAsim(T, P, d0); }
  /* microexpresión propia cada pocos segundos: entra rápido, se sostiene y se va despacio */
  if (!ctx.sinMicro) { if (!X.ev && t > X.next) { const L = P.micro, m = L[Math.floor(X.rnd() * L.length)]; X.ev = { G: m[0], t0: t, d: m[1] }; X.n++; if (typeof window !== 'undefined') window.DK_EXPR = (window.DK_EXPR || 0) + 1; }
    if (X.ev) { const u = (t - X.ev.t0) / X.ev.d; if (u >= 1 || u < 0) { X.ev = null; X.next = t + P.cada[0] + X.rnd() * (P.cada[1] - P.cada[0]); } else { const env = smoothstepJS(0, .15, u) * (1 - smoothstepJS(.6, 1, u)); dkExSumar(T, X.ev.G, env, P); } } }
  /* al hablar las cejas marcan el acento de la voz (el lado dominante un poco más); al escuchar, su gesto de atención */
  if (ctx.habla) { const pz = typeof ctx.pulso === 'number' ? ctx.pulso : (.5 + .5 * Math.sin(t * 5.1 + X.ph[0])) * .6, k = pz * .32 * P.habla; T.bL += k * (P.dom === 'L' ? 1.25 : .85); T.bR += k * (P.dom === 'R' ? 1.25 : .85); T.inn += k * .2; }
  else if (ctx.escucha) dkExSumar(T, P.esc, 1, P);
  /* vida: ondas lentas distintas en cada lado (nunca una cara congelada ni un espejo perfecto) */
  const ond = (i, a) => a * (.6 * Math.sin(t * (.23 + i * .017) + X.ph[i]) + .4 * Math.sin(t * (.61 + i * .023) + X.ph[i + 10]));
  T.smL += ond(0, .045); T.smR += ond(1, .045); T.bL += ond(2, .06); T.bR += ond(3, .06); T.inn += ond(4, .04); T.pre += ond(5, .05); T.squ += ond(6, .03); T.des += ond(7, .03);
  /* r2 microvariación rápida (períodos de 0,7 a 2 s), independiente por lado: tensión fina de cejas, comisuras y párpados */
  const rap = (i, a) => a * (.55 * Math.sin(t * (3.1 + i * .37) + X.ph[i + 10]) + .45 * Math.sin(t * (8.3 + i * .53) + X.ph[i + 20]) * .5);
  T.smL += rap(0, .035); T.smR += rap(1, .035); T.bL += rap(2, .045); T.bR += rap(3, .045); T.parL += rap(4, .04); T.parR += rap(5, .04); T.pre += rap(6, .03);
  /* límites del perfil (el ánimo y las reacciones no rebasan la personalidad) */
  if (P.lim) for (const c in P.lim) T[c] = Math.max(P.lim[c][0], Math.min(P.lim[c][1], T[c]));
  /* cabeza del perfil: mentón arriba (Ricardo), cabeza gacha al empezar (Ana), ladeada (Mario, Laura); al hablar cambia un poco */
  const C = P.cab || {}, ini = (C.inicio || 0) * (1 - smoothstepJS(3, 7, t - X.t0)), cz = (C.z || 0) * (ctx.escucha ? 1.25 : 1), MPa = DKP_MIRA[X.quien] || DKP_MIRA.neutro, at = ctx.compa && !ctx.habla && !ctx.escucha && !ctx.piensa ? (MPa.atiende || 0) : 0,   /* #230 r2 en reposo voltea a ver al compañero (Ana, de reojo y cabizbaja) */
    cx = (ctx.habla && C.habla !== undefined ? C.habla : (C.x || 0)) + ini + (at ? MPa.baja || 0 : 0), cy = (C.y || 0) * (ctx.habla ? .35 : 1) * (1 - (at ? .8 : 0)) + (at ? Math.max(-.5, Math.min(.5, ctx.compa.y || 0)) * at : 0);   /* r3 y: desvía la mirada a un lado (Ana: al piso y de lado; al hablar casi te mira) */
  { const kc = 1 - Math.exp(-2.5 * dt); X.cab.x += (cx - X.cab.x) * kc; X.cab.z += (cz - X.cab.z) * kc; X.cab.y = (X.cab.y || 0) + (cy - (X.cab.y || 0)) * kc; }
  /* r3 mirada del perfil (ojos): Ana baja la vista y la desvía; al hablar casi te mira; cada tanto la levanta un instante y vuelve a bajarla */
  { const Mi = P.mir || { x: 0, y: 0 }, hk = ctx.habla ? .35 : ctx.escucha ? .6 : 1, sg = Mi.sigue === undefined ? 1 : Mi.sigue, MP = DKP_MIRA[X.quien] || DKP_MIRA.neutro;
    /* #230 los ojos buscan el punto que se les da (ctx.mirar: la cámara o los ojos de quien habla), medido desde los ojos con la cabeza como está en este cuadro:
       llegan antes que la cabeza y cubren lo que al cuello le falta girar (antes solo se compensaba la altura, desde el hueso de la cabeza) */
    let A = null; if (ctx.mirar && ctx.mirar.isVector3) { try { A = dkMirarA(av, ctx.mirar); } catch (e) { A = null; } } X.mirA = A;
    let mx = (Mi.x || 0) * hk, my = (Mi.y || 0) * hk; const by = my;
    /* ganancia medida en Ricardo y Ana: el globo pintado gira de más en pantalla (0,3 rad se ve como ojos en blanco); a lo ancho se usa la mitad del ángulo real.
       La altura sigue con ctx.mirarY (ya ajustada a ojo en #229 r3): con el ángulo geométrico completo el iris bajaba y se veía la esclerótica arriba. */
    if (typeof ctx.mirarY === 'number') my += ctx.mirarY * sg; if (A) mx += A.x * DKP_GAN * sg; else if (typeof ctx.mirarX === 'number') mx += ctx.mirarX * DKP_GAN * sg;
    if (Mi.sube && !ctx.habla) { const f = (t + X.ph[29]) % Mi.sube[0]; if (f < Mi.sube[1]) { const e = Math.sin(Math.PI * f / Mi.sube[1]); mx *= 1 - e; my *= 1 - e * .85; } }
    /* #230 r2 azar propio de la mirada (no consume el de las microexpresiones: la firma del rostro queda igual que antes) */ if (!X.rm) { let g = (2654435761 ^ Math.floor(X.ph[3] * 1e6)) >>> 0; X.rm = () => { g = (Math.imul(g, 1664525) + 1013904223) >>> 0; return g / 4294967296; }; }
    /* #230 desviar la mirada al pensar: mientras piensa la respuesta (ctx.piensa) la vista se va a su lado de pensar (Ricardo arriba y de lado, Ana al piso…);
       al hablar lo hace a ratos (0,5–1,2 s cada 2,5–5,5 s) y vuelve a quien le habla */
    const Z = X.pz = X.pz || { k: 0, t1: 0, next: t + 1.5 + X.rm() * 2, dx: 1, dy: 1, n: 0 }; let pk = 0;
    if (ctx.piensa) { pk = .85 + .15 * Math.sin(t * .9 + X.ph[28]); Z.t1 = 0; }
    else if (ctx.habla) { if (!Z.t1 && t > Z.next) { Z.t1 = t + .5 + X.rm() * .7; Z.dx = .75 + X.rm() * .45; Z.dy = .75 + X.rm() * .45; Z.n++; } if (Z.t1 && t > Z.t1) { Z.t1 = 0; Z.next = t + 2.5 + X.rm() * 3; } pk = Z.t1 ? 1 : 0; }
    else { Z.t1 = 0; Z.next = Math.max(Z.next, t + 1.2); }
    Z.k += (pk - Z.k) * (1 - Math.exp(-(pk > Z.k ? 14 : 6) * dt)); mx += ((Mi.x || 0) * hk + MP.piensa[0] * Z.dx - mx) * Z.k; my += (by + MP.piensa[1] * Z.dy - my) * Z.k;
    /* #230 sacadas: saltos pequeños y rápidos entre los ojos y la boca de quien mira (triángulo social), con el ritmo del perfil (Karla inquieta, Ricardo y Diego sostienen) */
    const S = X.sac = X.sac || { x: 0, y: 0, tx: 0, ty: 0, f: 0, n: 0, next: t + MP.sac[0] * (.3 + X.rm()) };
    if (t > S.next) { const am = MP.sac[2] * (Z.k > .5 ? 1.5 : 1), r = X.rm(), j = () => (X.rm() - .5) * am * .5; let f = r < .3 ? 1 : r < .6 ? 2 : r < .82 ? 0 : 3; if (f === S.f) f = f === 1 ? 2 : f === 2 ? 1 : 0;
      S.f = f; S.tx = (f === 1 ? am : f === 2 ? -am : 0) + j(); S.ty = (f === 3 ? am * 1.3 : 0) + j(); S.n++; S.next = t + MP.sac[0] + X.rm() * (MP.sac[1] - MP.sac[0]); }
    const ks = 1 - Math.exp(-45 * dt); S.x += (S.tx - S.x) * ks; S.y += (S.ty - S.y) * ks;
    /* la base va rápido (cambio de objetivo = sacada grande, ≈0,1 s) y un salto grande pide un parpadeo, como en las personas */
    const tx = Math.max(-.36, Math.min(.36, mx)), ty = Math.max(-.28, Math.min(.33, my)); X.mirB = X.mirB || { x: tx, y: ty, px: tx, py: ty };
    if (Math.hypot(tx - X.mirB.px, ty - X.mirB.py) > .14) X.pideParp = t; X.mirB.px = tx; X.mirB.py = ty;
    const km = 1 - Math.exp(-14 * dt); X.mirB.x += (tx - X.mirB.x) * km; X.mirB.y += (ty - X.mirB.y) * km;
    X.mir = X.mir || { x: 0, y: 0 }; X.mir.x = Math.max(-.38, Math.min(.38, X.mirB.x + S.x)); X.mir.y = Math.max(-.3, Math.min(.35, X.mirB.y + S.y));
    /* convergencia según la distancia (nunca bizco: máx. 0,05 rad; sin objetivo, a 2 m de conversación) */
    const dd = A ? Math.max(.35, A.d) : 2, ipd = A && A.ipd > .03 && A.ipd < .1 ? A.ipd : .063, vg = Math.min(.025, Math.atan(ipd / 2 / dd) * DKP_GAN) * (1 - .5 * Z.k); X.ver = X.ver === undefined ? vg : X.ver + (vg - X.ver) * km;
    /* el párpado superior acompaña al ojo: baja al mirar abajo y sube al mirar arriba (sin ojos saltones al mirar arriba) */
    /* #230 r2 párpado del perfil: Ricardo con los párpados un poco caídos (seguro, sostiene la mirada), Ana entrecerrados (tímida) */ T.parL += MP.pes || 0; T.parR += (MP.pes || 0) * .4;
    const dl = Math.max(-.07, Math.min(.1, (X.mir.y - by) * .35));   /* suave: más, y el párpado tapa el iris (se ve somnoliento) */ T.parL += dl; T.parR += dl; if (P.lim) ['parL', 'parR'].forEach(c => { if (P.lim[c]) T[c] = Math.max(P.lim[c][0], Math.min(P.lim[c][1], T[c])); }); }
  /* transición suave: el gesto aparece rápido (≈0,12 s) y se relaja despacio (≈0,35 s), con límite de -1 a 1 */
  let mx = 0; const SYM = (T.smL + T.smR) / 2, SYMB = (T.bL + T.bR) / 2; DKX_CANALES.forEach(c => { const g = (window.DK_SIN_CENO && ['pin', 'fro', 'squ', 'pre', 'des', 'parL', 'parR'].includes(c)) ? 0 : (window.DK_SIN_CENO && c === 'inn') ? Math.max(0, Math.min(1, T[c])) : (window.DK_SIN_CENO && (c === 'bL' || c === 'bR' || c === 'smL' || c === 'smR')) ? 0 : (window.DK_LABIO_SIM && (c === 'smL' || c === 'smR')) ? Math.max(-1, Math.min(1, SYM)) : (window.DK_LABIO_SIM && (c === 'bL' || c === 'bR')) ? Math.max(-1, Math.min(1, SYMB)) : Math.max(-1, Math.min(1, T[c])), v = X.ch[c], r = Math.abs(g) > Math.abs(v) ? 8 : 3, nv = v + (g - v) * (1 - Math.exp(-r * dt)); mx = Math.max(mx, Math.abs(nv - v)); X.ch[c] = nv; });
  X.max = Math.max(X.max * .98, mx / Math.max(dt, 1e-3)); X.obj = T;
  dkExAplicar(av); return X.ch; }
/* #241 apertura de la mandíbula al hablar (0-1) para modelos sin hueso de mandíbula: la piel del labio inferior y el mentón baja en el shader */
function dkExBoca(av, v) { const X = av && av.dkx; if (!X) return false; X.boca = Math.max(0, Math.min(1, v || 0)); if (!X.mallas || X.obj0 !== av.obj) dkExAplicar(av); (X.mallas || []).forEach(o => { dkExU(o.material).v.value.z = X.boca; }); return !!(X.mallas && X.mallas.length); }
/* sube los canales a los materiales de piel de este avatar */
function dkExAplicar(av) { const X = av.dkx; if (!X) return 0; if (!X.mallas || X.obj0 !== av.obj) { X.obj0 = av.obj; X.mallas = []; av.obj.traverse(o => { if (o.isMesh && o.material && o.material.dkExDe && o.geometry && o.geometry.userData.dkExFr) X.mallas.push(o); }); }
  const c = X.ch; X.mallas.forEach(o => { const U = dkExU(o.material), F = o.geometry.userData.dkExFr; U.a.value.set(c.smL, c.smR, c.bL, c.bR); U.b.value.set(c.inn, c.pin, c.fro, c.squ); U.c.value.set(c.pre, c.des, c.parL, c.parR);
    U.l.value.set(F[0].x, F[0].y, F[0].z, F[3]); U.u.value.set(F[1].x, F[1].y, F[1].z, 0); U.f.value.set(F[2].x, F[2].y, F[2].z, 0);
    const O = o.geometry.userData.dkExOjos; if (O) { U.o0.value.set(O[0].x, O[0].y, O[0].z, 1); U.o1.value.set(O[1].x, O[1].y, O[1].z, 1); U.m.value.set(X.mir ? X.mir.x : 0, X.mir ? X.mir.y : 0, X.P.ojo || 0, X.P.lab || 0);
      /* #230 convergencia: el ojo de su izquierda gira hacia su derecha y viceversa (ojos que miran a algo cercano, no paralelos ni perdidos) */ const gu = o.geometry.userData; if (gu.dkVerS === undefined) gu.dkVerS = Math.sign(O[0].clone().sub(O[1]).dot(F[0])) || 1; const vv = X.ver || 0; U.v.value.set(-gu.dkVerS * vv, gu.dkVerS * vv, X.boca || 0, 0); } else U.v.value.z = X.boca || 0; });
  /* r3 modelos con huesos en la cara (oficina): comisuras, mejillas y cejas también se mueven con sus huesos (la piel pesada a esos huesos sigue la sonrisa sin deformarse);
     posición = reposo + desvío (no se acumula). Eje x local del hueso = arriba (como en #210). */
  if (X.hb === undefined) { X.hb = null; const B = {}; let le = null, re = null; av.obj.traverse(o => { if (!o.isBone) return; if (/LEye$/.test(o.name)) le = o; if (/REye$/.test(o.name)) re = o;
      const m = o.name.match(/(L|R|M)(MouthCorner|Cheek|InnerEyebrow|OuterEyebrow|MiddleEyebrow)$/); if (m && !B[m[1] + m[2]]) { B[m[1] + m[2]] = o; o.userData.dkx0 = o.position.clone(); } });
    if (B.LMouthCorner && B.RMouthCorner && le && re) X.hb = { B, d: le.position.distanceTo(re.position) }; }
  if (X.hb) { const { B, d } = X.hb, mv = (n, v) => { const b = B[n]; if (b && b.userData.dkx0) { b.position.copy(b.userData.dkx0); b.position.x += v * d; } };
    ['L', 'R'].forEach(sd => { const sm = c['sm' + sd], br = c['b' + sd]; mv(sd + 'MouthCorner', sm * .085 - c.fro * .07); mv(sd + 'Cheek', Math.max(0, sm) * .045 + c.squ * .03);
      mv(sd + 'InnerEyebrow', br * .1 + c.inn * .08 - c.pin * .06); mv(sd + 'OuterEyebrow', br * .13 - c.inn * .01); }); mv('MMiddleEyebrow', c.inn * .06 - c.pin * .07); }
  return X.mallas.length; }
