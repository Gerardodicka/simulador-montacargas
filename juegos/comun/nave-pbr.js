/* nave-pbr.js · Materiales PBR de la nave (piso, pintura de seguridad, muros, zoclo, columnas y techo).
   Todo se genera por código (canvas con semilla fija): nada se descarga en tiempo de ejecución.
   Calidad: QUALITY.preset → alta = macro-textura de piso 2048 px y estructura de techo completa; media/baja = mapas reducidos y menos piezas.
   Ganchos: buildFloor/paintLine/paintLabel (almacen-comun.js) y buildWalls (simulador-montacarga.html, turno-seguro-3d.html) llaman a estas funciones sólo si existen. */
(function () {
    const NV = window.NAVE_PBR = { tex: {}, mats: {} };
    const nvQ = () => { try { const p = QUALITY.preset; return p === QUALITY_PRESETS.alta ? 2 : p === QUALITY_PRESETS.baja ? 0 : 1; } catch (e) { return 1; } };
    const rng = seed => { let a = seed >>> 0; return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; };
    const cv = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
    const aniso = () => { try { return Math.min(8, renderer.capabilities.getMaxAnisotropy()); } catch (e) { return 4; } };
    const mkTex = (c, srgb) => { const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; if (srgb) t.encoding = THREE.sRGBEncoding; t.anisotropy = aniso(); return t; };
    const lin = h => new THREE.Color(h).convertSRGBToLinear();
    const clamp01 = v => v < 0 ? 0 : v > 1 ? 1 : v;

    // ---------- ruido fbm repetible (R y G: dos semillas, B: ruido blanco) ----------
    function noiseTex() { if (NV.tex.noise) return NV.tex.noise; const S = 256, c = cv(S, S), g = c.getContext('2d'), img = g.createImageData(S, S), d = img.data;
        const fbm = seed => { const out = new Float32Array(S * S); let amp = 0.5, tot = 0;
            for (let o = 0, n = 4; o < 6; o++, n *= 2, amp *= 0.55) { const r = rng(seed + o * 131), L = new Float32Array(n * n); for (let i = 0; i < L.length; i++) L[i] = r(); const cell = S / n;
                for (let y = 0; y < S; y++) { const fy = y / cell, y0 = Math.floor(fy), ty = fy - y0, sy = ty * ty * (3 - 2 * ty), y1 = (y0 + 1) % n;
                    for (let x = 0; x < S; x++) { const fx = x / cell, x0 = Math.floor(fx), tx = fx - x0, sx = tx * tx * (3 - 2 * tx), x1 = (x0 + 1) % n; const a = L[y0 * n + x0], b = L[y0 * n + x1], e = L[y1 * n + x0], f = L[y1 * n + x1]; const top = a + (b - a) * sx, bot = e + (f - e) * sx; out[y * S + x] += amp * (top + (bot - top) * sy); } }
                tot += amp; }
            for (let i = 0; i < out.length; i++) out[i] = clamp01((out[i] / tot - 0.5) * 2.4 + 0.5); return out; };
        const A = fbm(11), B = fbm(97), r = rng(5); for (let i = 0; i < S * S; i++) { d[i * 4] = A[i] * 255; d[i * 4 + 1] = B[i] * 255; d[i * 4 + 2] = r() * 255; d[i * 4 + 3] = 255; }
        g.putImageData(img, 0, 0); const t = mkTex(c, false); t.anisotropy = 1; NV.tex.noise = t; return t; }

    // perfil trapecial de lámina (pendiente en m/m) → mapa normal + albedo con oclusión en los valles
    function ribProfile(P) { // P = píxeles por canal; devuelve {h, s} por píxel
        const h = new Float32Array(P), s = new Float32Array(P), crest = 0.22, slope = 0.1, depth = 0.028, pxM = 0.3 / P;   // canal de 0.30 m, cresta 22 %, faldón 10 %
        for (let i = 0; i < P; i++) { const u = i / P; let hh, ss;
            if (u < crest) { hh = 1; ss = 0; } else if (u < crest + slope) { hh = 1 - (u - crest) / slope; ss = -depth / (slope * P * pxM); } else if (u > 1 - slope) { hh = (u - (1 - slope)) / slope; ss = depth / (slope * P * pxM); } else { hh = 0; ss = 0;
                const m1 = crest + slope + (1 - crest - 2 * slope) * 0.33, m2 = crest + slope + (1 - crest - 2 * slope) * 0.67, w = 0.025;   // nervaduras menores en la artesa
                [m1, m2].forEach(m => { const dd = (u - m) / w; if (Math.abs(dd) < 1) { hh += 0.08 * Math.cos(dd * Math.PI / 2); ss += -0.08 * depth * Math.sin(dd * Math.PI / 2) * Math.PI / 2 / (w * P * pxM); } }); }
            h[i] = hh; s[i] = ss; } return { h, s }; }

    // ---------- lámina acanalada de muro (1 m × 3 m por mosaico) ----------
    function muroTex() { if (NV.tex.muro) return NV.tex.muro; const q = nvQ(), W = q ? 512 : 256, H = W * 3, P = Math.round(W * 0.3), r = rng(21);
        const prof = ribProfile(P), A = cv(W, H), N = cv(W, H), R = cv(W, H), ga = A.getContext('2d'), gn = N.getContext('2d'), gr = R.getContext('2d');
        const ia = ga.createImageData(W, H), inn = gn.createImageData(W, H), ir = gr.createImageData(W, H);
        for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const k = (y * W + x) * 4, p = x % P, hh = prof.h[p], ss = prof.s[p]; const len = Math.hypot(ss, 1);
            const nz = (Math.random() - 0.5) * 6, roll = Math.sin(x * 0.9 + y * 0.002) * 1.2;   // grano de pintura y rastro de rodillo
            const nx = -ss / len, cr = Math.round(P * 0.22), ed = (p === cr || p === cr + 1) ? 16 : (p === cr + 2 ? 6 : 0);   // sombreado horneado (luz rasante desde la izquierda) + filo brillante en la cresta
            const ao = (0.74 + 0.26 * hh) * (1 + 0.2 * nx) * (hh < 0.08 ? 0.92 : 1); const base = 142 * ao + nz + roll + ed; ia.data[k] = base - 4; ia.data[k + 1] = base - 1; ia.data[k + 2] = base + 3; ia.data[k + 3] = 255;
            inn.data[k] = (-ss / len * 0.5 + 0.5) * 255; inn.data[k + 1] = 128; inn.data[k + 2] = (1 / len * 0.5 + 0.5) * 255; inn.data[k + 3] = 255;
            const rg = 158 + (1 - hh) * 34 + nz * 2; ir.data[k] = ir.data[k + 1] = ir.data[k + 2] = rg; ir.data[k + 3] = 255; }
        ga.putImageData(ia, 0, 0); gn.putImageData(inn, 0, 0); gr.putImageData(ir, 0, 0);
        // traslape lateral de la hoja (u = 0) y tornillos autotaladrantes en los largueros (cada 1.5 m)
        ga.fillStyle = 'rgba(30,34,44,.6)'; ga.fillRect(0, 0, Math.max(2, W / 170), H); ga.fillStyle = 'rgba(255,255,255,.28)'; ga.fillRect(Math.max(2, W / 170), 0, 1, H); gn.fillStyle = 'rgb(40,128,200)'; gn.fillRect(0, 0, Math.max(2, W / 170), H);
        const pxm = W; [0.75, 2.25].forEach(yy => { const y = H - yy * pxm / 1; for (let p0 = 0; p0 < W; p0 += P) { const x = p0 + P * 0.61; const rr = Math.max(2, W / 140);
            ga.fillStyle = 'rgba(28,30,34,.95)'; ga.beginPath(); ga.arc(x, y, rr * 1.9, 0, 7); ga.fill(); ga.fillStyle = 'rgba(176,180,186,1)'; ga.beginPath(); ga.arc(x, y, rr * 1.1, 0, 7); ga.fill(); ga.fillStyle = 'rgba(255,255,255,.6)'; ga.beginPath(); ga.arc(x - rr * 0.35, y - rr * 0.35, rr * 0.4, 0, 7); ga.fill();
            if (r() < 0.62) { const gg = ga.createLinearGradient(0, y, 0, y + pxm * (0.2 + r() * 0.5)); gg.addColorStop(0, 'rgba(118,66,32,.48)'); gg.addColorStop(1, 'rgba(120,72,40,0)'); ga.fillStyle = gg; ga.fillRect(x - rr * 0.7, y, rr * 1.4, pxm * 0.5); }   // escurrimiento de óxido
            gn.fillStyle = 'rgb(128,128,255)'; gn.beginPath(); gn.arc(x, y, rr * 1.7, 0, 7); gn.fill(); gr.fillStyle = 'rgb(170,170,170)'; gr.beginPath(); gr.arc(x, y, rr * 1.7, 0, 7); gr.fill(); } });
        NV.tex.muro = { map: mkTex(A, true), normal: mkTex(N, false), rough: mkTex(R, false) }; return NV.tex.muro; }

    // ---------- block de concreto pintado (zoclo): 1.6 m × 0.4 m (dos hiladas de 40 × 20 cm, cuatrapeado) ----------
    function zocloTex() { if (NV.tex.zoclo) return NV.tex.zoclo; const q = nvQ(), W = q ? 1024 : 512, H = W / 4, s = W / 1.6, r = rng(33);
        const A = cv(W, H), hgt = new Float32Array(W * H), ga = A.getContext('2d'), ia = ga.createImageData(W, H), jw = 0.011 * s;
        for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const row = Math.floor(y / (H / 2)), off = row ? 0.2 * s : 0; const bx = ((x + off) % (0.4 * s)), by = y % (H / 2);
            const dj = Math.min(bx, 0.4 * s - bx, by, H / 2 - by); const groove = dj < jw ? Math.cos(dj / jw * Math.PI / 2) : 0; const pit = Math.random() < 0.004 ? 0.5 : 0;
            hgt[y * W + x] = 1 - groove * 0.9 - pit * 0.3; const k = (y * W + x) * 4, nz = (Math.random() - 0.5) * 7, dk = 1 - groove * 0.35 - pit * 0.25;
            ia.data[k] = (27 + nz) * dk; ia.data[k + 1] = (77 + nz) * dk; ia.data[k + 2] = (134 + nz) * dk; ia.data[k + 3] = 255; }
        ga.putImageData(ia, 0, 0);
        for (let i = 0; i < 14; i++) { const x = r() * W, y = r() * H, n = 3 + r() * 8; ga.fillStyle = `rgba(${105 + r() * 30},${108 + r() * 30},${112 + r() * 25},.85)`; ga.beginPath(); for (let k = 0; k < n; k++) { const a = k / n * 6.283, rr = (0.3 + r()) * s * 0.006 * (1 + r() * 2); ga.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); } ga.fill(); }   // despostillados (concreto expuesto)
        for (let i = 0; i < 18; i++) { const x = r() * W, y = r() * H, L = s * (0.05 + r() * 0.25); ga.strokeStyle = `rgba(${r() < 0.5 ? '210,215,222' : '15,18,26'},${0.15 + r() * 0.25})`; ga.lineWidth = 1 + r(); ga.beginPath(); ga.moveTo(x, y); ga.lineTo(x + L, y + (r() - 0.5) * L * 0.2); ga.stroke(); }   // rayones
        const N = cv(W, H), gn = N.getContext('2d'), inn = gn.createImageData(W, H), str = 3.2;
        for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const hx = (hgt[y * W + (x + 1) % W] - hgt[y * W + (x - 1 + W) % W]) * str, hy = (hgt[((y + 1) % H) * W + x] - hgt[((y - 1 + H) % H) * W + x]) * str; const len = Math.hypot(hx, hy, 1), k = (y * W + x) * 4;
            inn.data[k] = (-hx / len * 0.5 + 0.5) * 255; inn.data[k + 1] = (hy / len * 0.5 + 0.5) * 255; inn.data[k + 2] = (1 / len * 0.5 + 0.5) * 255; inn.data[k + 3] = 255; }
        gn.putImageData(inn, 0, 0);
        NV.tex.zoclo = { map: mkTex(A, true), normal: mkTex(N, false) }; return NV.tex.zoclo; }

    // ---------- material con coordenadas de mundo (muros y zoclo: sin costuras ni estiramientos entre tramos) ----------
    function worldMat(kind) { if (NV.mats[kind]) return NV.mats[kind]; const T = kind === 'zoclo' ? zocloTex() : muroTex(), panel = kind === 'zoclo' ? new THREE.Vector2(1.6, 0.4) : new THREE.Vector2(1.0, 3.0);
        const m = new THREE.MeshStandardMaterial({ map: T.map, normalMap: T.normal, roughnessMap: T.rough || null, roughness: kind === 'zoclo' ? 0.9 : 0.5, metalness: kind === 'zoclo' ? 0.0 : 0.68, envMapIntensity: kind === 'zoclo' ? 0.35 : 1.25 });
        m.normalScale.set(kind === 'zoclo' ? 1.0 : 1.7, kind === 'zoclo' ? 1.0 : 1.7); m.extensions = m.extensions || {}; m.extensions.derivatives = true;
        m.onBeforeCompile = sh => { sh.uniforms.uNvPanel = { value: panel }; sh.uniforms.uNvNoise = { value: noiseTex() }; sh.uniforms.uNvTop = { value: (typeof WAREHOUSE !== 'undefined' ? WAREHOUSE.h : 12) };
            sh.vertexShader = 'uniform vec2 uNvPanel;\nvarying vec3 vNvW;\nvarying float vNvU;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
                vec4 nvWp = modelMatrix * vec4(transformed, 1.0); vec3 nvWn = normalize(mat3(modelMatrix) * objectNormal); vec2 nvUV;
                if (abs(nvWn.y) > 0.5) nvUV = nvWp.xz; else if (abs(nvWn.x) > 0.5) nvUV = vec2(-nvWp.z * sign(nvWn.x), nvWp.y); else nvUV = vec2(nvWp.x * sign(nvWn.z), nvWp.y);
                vNvW = nvWp.xyz; vNvU = nvUV.x;
                #ifdef USE_UV
                vUv = nvUV / uNvPanel;
                #endif`);
            sh.fragmentShader = 'uniform vec2 uNvPanel;\nuniform sampler2D uNvNoise;\nuniform float uNvTop;\nvarying vec3 vNvW;\nvarying float vNvU;\n' + (kind === 'zoclo' ? '#define NV_ZOCLO\n' : '') + sh.fragmentShader
                .replace('#include <map_fragment>', `#include <map_fragment>
                float nvH = vNvW.y; float nvS = texture2D(uNvNoise, vec2(vNvU * 0.13, nvH * 0.012)).r; float nvN2 = texture2D(uNvNoise, vec2(vNvU * 0.41, nvH * 0.41)).g;
                float nvPan = fract(sin(floor(vNvU / uNvPanel.x) * 91.7 + floor(nvH / 6.0) * 17.3) * 43758.5);
                #ifdef NV_ZOCLO
                  float nvDirt = (1.0 - smoothstep(0.0, 0.2, nvH)) * (0.6 + 0.4 * nvN2) * 0.8;   // polvo y salpicadura del trapeador al pie
                  float nvStr = 0.0; diffuseColor.rgb *= (1.0 - 0.5 * nvDirt) * (0.95 + 0.1 * nvN2) * (0.42 + 0.58 * smoothstep(0.0, 0.16, nvH));   // oclusión de contacto con el piso
                  // raspones de horquilla/llanta: segmentos horizontales discretos (no ruido estirado) a 8–40 cm, block gris expuesto + embarrado de hule alrededor
                  float nvScr = 0.0, nvRub = 0.0;
                  for (int i = 0; i < 2; i++) { float per = i == 0 ? 2.3 : 3.7; float cu = floor(vNvU / per + float(i) * 0.5); float uu = fract(vNvU / per + float(i) * 0.5);
                    float h1 = fract(sin(cu * 12.9898 + float(i) * 4.1) * 43758.5), h2 = fract(sin(cu * 78.233 + float(i) * 1.7) * 23421.6), h3 = fract(sin(cu * 39.425 + float(i) * 9.3) * 12543.1);
                    float x0 = h2 * 0.45, x1 = x0 + 0.15 + h3 * 0.4; float inX = smoothstep(x0, x0 + 0.03, uu) * (1.0 - smoothstep(x1 - 0.08, x1, uu));
                    float yc = 0.08 + h1 * 0.32 + (uu - x0) * (h3 - 0.5) * 0.06; float th = 0.004 + 0.016 * h3 * (0.6 + 0.4 * nvN2); float dd = abs(nvH - yc);
                    float on = step(0.3, h1);
                    nvScr = max(nvScr, on * inX * (1.0 - smoothstep(th * 0.6, th, dd)) * smoothstep(0.35, 0.6, texture2D(uNvNoise, vec2(vNvU * 3.1, nvH * 9.0)).r + 0.25));
                    nvRub = max(nvRub, on * inX * (1.0 - smoothstep(0.0, th * 4.0 + 0.012, dd)) * 0.55); }
                  diffuseColor.rgb *= 1.0 - 0.55 * nvRub;
                  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.34, 0.33, 0.315) * (0.8 + 0.4 * nvN2), nvScr * 0.9); nvDirt = max(nvDirt, nvScr * 0.5 + nvRub * 0.3);
                #else
                  float nvDirt = (1.0 - smoothstep(1.25, 4.2, nvH)) * (0.4 + 0.6 * nvN2) + (1.0 - smoothstep(1.2, 1.75, nvH)) * 0.55;   // salpicadura del trapeador + oclusión sobre el tapajunta
                  float nvThin = texture2D(uNvNoise, vec2(vNvU * 2.3, nvH * 0.018)).r * texture2D(uNvNoise, vec2(vNvU * 0.9 + 0.37, nvH * 0.05)).g;
                  float nvStr = max(smoothstep(0.5, 0.82, nvS) * 0.8, smoothstep(0.32, 0.55, nvThin)) * (0.25 + 0.75 * smoothstep(1.5, uNvTop, nvH));   // escurrimientos anchos y finos desde la cumbrera
                  float nvSoot = smoothstep(uNvTop - 3.5, uNvTop, nvH) * (0.5 + 0.5 * nvN2);
                  float nvLap = abs(fract(nvH / 6.0 + 0.5) - 0.5) * 6.0; float nvLw = max(fwidth(nvH), 1e-4); nvLap = (1.0 - smoothstep(0.004, 0.004 + nvLw * 1.5, nvLap)) * min(1.0, 0.01 / nvLw) * step(1.0, nvH) * step(nvH, uNvTop - 1.0);
                  float nvRust = (1.0 - smoothstep(1.26, 1.8, nvH)) * smoothstep(0.42, 0.72, texture2D(uNvNoise, vec2(vNvU * 1.7, nvH * 1.3)).g);   // óxido en el borde inferior de la hoja (sobre el tapajunta)
                  diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.78, 0.5, 0.3), nvRust * 0.75); nvDirt += nvRust * 0.3;
                  float nvTopAO = smoothstep(uNvTop - 1.4, uNvTop, nvH);   // oclusión bajo la cubierta
                  float nvPan2 = fract(sin(floor(vNvU / uNvPanel.x) * 12.9 + 4.1) * 23421.6); diffuseColor.rgb *= (1.0 - 0.5 * nvTopAO) * (1.0 - 0.45 * nvLap) * (1.0 + (nvPan - 0.5) * 0.3) * vec3(1.0 + (nvPan2 - 0.5) * 0.03, 1.0, 1.0 - (nvPan2 - 0.5) * 0.03) * (1.0 - 0.55 * clamp(nvDirt, 0.0, 1.0)) * (1.0 - 0.42 * nvStr) * (1.0 - 0.38 * nvSoot) * vec3(1.0, 0.99 - 0.03 * nvDirt, 0.97 - 0.07 * nvDirt);
                #endif`)
                .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
                roughnessFactor = clamp(roughnessFactor + clamp(nvDirt, 0.0, 1.0) * 0.25 + nvStr * 0.12, 0.05, 1.0);`); };
        m.customProgramCacheKey = () => 'naveWorld_' + kind; NV.mats[kind] = m; return m; }
    window.naveMuroMat = () => worldMat('muro');
    window.naveZocloMat = () => worldMat('zoclo');
    // remates de lámina: esquineros en L en las 4 esquinas interiores y tapajuntas horizontales que enmarcan la franja de policarbonato (silueta en esquinas y remates)
    window.naveRemates = function (grp, W, D, h) { try { const M = window.naveLaminaGalv(), hw = W / 2 - 0.25, hd = D / 2 - 0.25, H0 = 1.26, L = h - H0, a = 0.2, t = 0.012;
            const add = (sx, sy, sz, x, y, z) => { const m = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), M); m.position.set(x, y, z); m.receiveShadow = true; grp.add(m); };
            [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([sx, sz]) => { const cx = sx * hw, cz = sz * hd; add(t, L, a, cx - sx * t / 2, H0 + L / 2, cz - sz * a / 2); add(a, L, t, cx - sx * a / 2, H0 + L / 2, cz - sz * t / 2); });
            [h - 2.18, h - 1.02].forEach(y => { add(W - 0.5, 0.08, 0.05, 0, y, -hd + 0.03); add(W - 0.5, 0.08, 0.05, 0, y, hd - 0.03); add(0.05, 0.08, D - 0.5, -hw + 0.03, y, 0); add(0.05, 0.08, D - 0.5, hw - 0.03, y, 0); }); } catch (e) { } };
    window.naveLaminaGalv = () => NV.mats.galv || (NV.mats.galv = new THREE.MeshStandardMaterial({ color: lin(0xb4bac2), metalness: 0.65, roughness: 0.38 }));

    // ---------- piso de concreto pulido: macro-textura única para toda la nave (huellas, aceite, polvo, grietas) ----------
    function pisoLayout(W, D, esc) {
        const L = { lanes: [], racks: [], oil: [], turns: [], docks: [], rackRows: [], cols: [] };
        if (esc === 'generico' && W === 60 && D === 90) { const AC = [-17.025, -4.675, 7.675, 20.025];
            AC.forEach(cx => { L.lanes.push({ p: [[cx, -43], [cx, -38], [cx, 1], [cx, 6]], w: 1.1, n: 30, j: 0.45 });
                [1, -1].forEach(sd => { L.lanes.push({ p: [[cx, -1], [cx, 5.5], [cx + sd * 3.5, 10], [cx + sd * 11, 11]], w: 1.1, n: 9, j: 0.5 }); L.lanes.push({ p: [[cx, -35], [cx, -39.5], [cx + sd * 3.5, -42], [cx + sd * 11, -42.3]], w: 1.1, n: 6, j: 0.5 }); L.turns.push([cx + sd * 1.8, 8.4], [cx + sd * 1.8, -40.6]); });
                for (let i = 0; i < 4; i++) L.oil.push([cx + (i % 2 ? 1.5 : -1.5), -36 + i * 9.5]); });
            L.lanes.push({ p: [[-29, 11], [-10, 10.6], [10, 11.4], [29, 11]], w: 1.3, n: 46, j: 2.2 }, { p: [[-29, -41.6], [0, -41.2], [29, -41.6]], w: 1.2, n: 26, j: 1.3 });
            [-20, -10, 0, 10].forEach((xd, i) => { L.lanes.push({ p: [[xd + 5, 12], [xd + 1.5, 22], [xd, 33], [xd, 46]], w: 1.2, n: 16, j: 0.6 }, { p: [[xd - 5, 12], [xd - 1.2, 23], [xd, 34], [xd, 46]], w: 1.2, n: 9, j: 0.6 }); L.oil.push([xd + 0.6, 41.5], [xd - 0.8, 38.5]); L.docks.push(xd); L.turns.push([xd + 2, 15]); });
            L.lanes.push({ p: [[-11, 12.5], [-17, 19], [-20, 26]], w: 1.2, n: 8, j: 0.6 });
            [[-21.7, -19.3], [-14.8, -6.9], [-2.4, 5.4], [9.9, 17.8], [22.3, 24.7]].forEach(([a, b]) => L.racks.push([a, -38, b, 1.2]));
            L.oil.push([-20, 26.5], [-19, 24.8], [3, 13], [-6, 9.5], [14, 12.6], [22, -41], [-14, -42.2], [6.5, -42.5]);
            [-20.475, -13.575, -8.125, -1.225, 4.225, 11.125, 16.575, 23.475].forEach(x => L.rackRows.push([x, -38, 14, 2.8, 2.4]));   // = buildRacks (postes cada 2.8 m, fondo 2.4 m)
            for (let z = -D / 2 + 10; z < D / 2 - 6; z += 10) L.cols.push([-W / 2 + 0.45, z], [W / 2 - 0.45, z]);   // = columnas perimetrales de buildWarehouseProps
        } else { const r = rng(77); for (let i = 0; i < 7; i++) { const vx = r() < 0.5, a = -0.42 + r() * 0.84; L.lanes.push(vx ? { p: [[a * W, -D / 2], [a * W + (r() - 0.5) * 4, 0], [a * W, D / 2]], w: 1.2, n: 14, j: 1.2 } : { p: [[-W / 2, a * D], [0, a * D + (r() - 0.5) * 4], [W / 2, a * D]], w: 1.2, n: 14, j: 1.2 }); }
            for (let i = 0; i < 14; i++) L.oil.push([(r() - 0.5) * W * 0.9, (r() - 0.5) * D * 0.9]); }
        return L; }

    function pisoMacro(W, D, esc) { const key = 'piso' + W + 'x' + D + esc; if (NV.tex[key]) return NV.tex[key];
        const q = nvQ(); let cw = q === 2 ? 2048 : q === 1 ? 1024 : 512, ch = Math.round(cw * D / W); if (ch > 4096) { cw = Math.round(cw * 4096 / ch); ch = 4096; }
        const s = cw / W, X = x => (x + W / 2) * s, Z = z => (z + D / 2) * s, r = rng(4242), L = pisoLayout(W, D, esc);
        // capas a resolución reducida (todas dibujan con coordenadas de la capa completa): lo suave a 1/8, las huellas a 1/2; lo fino a resolución completa
        const sub = k => { const c = cv(Math.ceil(cw / k), Math.ceil(ch / k)), G = c.getContext('2d'); G.scale(1 / k, 1 / k); G.lineCap = 'round'; return { c, G }; };
        const C = cv(cw, ch), g = C.getContext('2d'), RR = sub(2), gr = RR.G, SC = sub(8), sc = SC.G, SR = sub(8), sr = SR.G, MC = sub(2), mc = MC.G;
        g.fillStyle = 'rgb(128,128,128)'; g.fillRect(0, 0, cw, ch); gr.fillStyle = 'rgb(140,140,140)'; gr.fillRect(0, 0, cw, ch); g.lineCap = 'round';   // rugosidad base ≈ 0.57 (pulido satinado, no espejo)
        const blob = (G, x, z, rad, rgb, a) => { const gg = G.createRadialGradient(X(x), Z(z), 0, X(x), Z(z), rad * s); gg.addColorStop(0, `rgba(${rgb},${a})`); gg.addColorStop(1, `rgba(${rgb},0)`); G.fillStyle = gg; G.fillRect(X(x) - rad * s, Z(z) - rad * s, 2 * rad * s, 2 * rad * s); };
        // 1) variación del colado y del pulido (tono por losa, nubes grandes y marcas circulares de la pulidora)
        //    cada paño de colado (6 × 6 m) tiene su propio tono y un barrido del allanado; los bordes quedan nítidos en la junta (no manchones difusos)
        for (let x = -W / 2; x < W / 2; x += 6) for (let z = -D / 2; z < D / 2; z += 6) { const v = r() - 0.5, a = 0.02 + Math.abs(v) * 0.07;
            g.fillStyle = v < 0 ? `rgba(46,43,38,${a})` : `rgba(252,250,244,${a * 0.85})`; g.fillRect(X(x), Z(z), 6 * s, 6 * s);
            const an = r() * 6.28, cx = X(x + 3), cz = Z(z + 3), dx = Math.cos(an) * 3 * s, dz = Math.sin(an) * 3 * s, gg = g.createLinearGradient(cx - dx, cz - dz, cx + dx, cz + dz);
            gg.addColorStop(0, `rgba(40,38,34,${0.015 + r() * 0.03})`); gg.addColorStop(0.55, 'rgba(128,128,128,0)'); gg.addColorStop(1, `rgba(250,248,242,${0.01 + r() * 0.025})`); g.fillStyle = gg; g.fillRect(X(x), Z(z), 6 * s, 6 * s);
            sr.fillStyle = `rgba(${v < 0 ? '255,255,255' : '0,0,0'},${0.02 + r() * 0.04})`; sr.fillRect(X(x), Z(z), 6 * s, 6 * s);
            for (let k = 0; k < 4; k++) { mc.strokeStyle = `rgba(255,255,255,${0.01 + r() * 0.016})`; mc.lineWidth = Math.max(2, 0.05 * s); mc.beginPath(); const rr = (0.4 + r() * 1.1) * s; mc.arc(X(x + r() * 6), Z(z + r() * 6), rr, r() * 6.28, r() * 6.28 + 2 + r() * 3); mc.stroke(); } }   // marcas circulares de la pulidora
        for (let i = 0; i < 40; i++) blob(sc, (r() - 0.5) * W, (r() - 0.5) * D, 7 + r() * 9, r() < 0.5 ? '30,30,28' : '250,248,240', 0.018 + r() * 0.022);   // variación muy amplia y suave (sin manchones)
        // 2) polvo junto a los muros y bajo los racks (zonas sin tránsito: más claro y más mate)
        [sr].forEach((G) => { const col = a => `rgba(255,255,255,${a * 2.4})`, bw = 1.8 * s;
            [[0, 0, bw, 0, 0, 0, bw, ch], [cw, 0, cw - bw, 0, cw - bw, 0, bw, ch], [0, 0, 0, bw, 0, 0, cw, bw], [0, ch, 0, ch - bw, 0, ch - bw, cw, bw]].forEach(([x0, y0, x1, y1, rx, ry, rw, rh]) => { const gg = G.createLinearGradient(x0, y0, x1, y1); gg.addColorStop(0, col(0.22)); gg.addColorStop(1, col(0)); G.fillStyle = gg; G.fillRect(rx, ry, rw, rh); }); });
        L.racks.forEach(([x0, z0, x1, z1]) => { sr.fillStyle = 'rgba(255,255,255,.22)'; sr.fillRect(X(x0), Z(z0), (x1 - x0) * s, (z1 - z0) * s); sc.fillStyle = 'rgba(244,242,236,.07)'; sc.fillRect(X(x0), Z(z0), (x1 - x0) * s, (z1 - z0) * s); });   // bajo los racks: sin tránsito, más limpio y uniforme
        // 3) tránsito: banda de mugre de rodado + huellas de llanta + huellas de hule + pulido por tráfico (menor rugosidad)
        const path = (G, pts, off, jit) => { const P = pts.map((p, i) => { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1; return [p[0] + (-dz / l) * off + (r() - 0.5) * jit, p[1] + (dx / l) * off + (r() - 0.5) * jit]; });
            G.beginPath(); G.moveTo(X(P[0][0]), Z(P[0][1])); for (let i = 1; i < P.length - 1; i++) { const mx = (P[i][0] + P[i + 1][0]) / 2, mz = (P[i][1] + P[i + 1][1]) / 2; G.quadraticCurveTo(X(P[i][0]), Z(P[i][1]), X(mx), Z(mz)); } const e = P[P.length - 1]; G.lineTo(X(e[0]), Z(e[1])); G.stroke(); };
        //    huellas en PARES (trocha fija sobre una trayectoria común), curvas en las vueltas, discontinuas; luego una máscara de baja frecuencia las desvanece a lo largo
        const jit = (pts, j) => pts.map(p => [p[0] + (r() - 0.5) * j, p[1] + (r() - 0.5) * j]), TR = sub(2), tg = TR.G;
        L.lanes.forEach(ln => { sr.strokeStyle = 'rgba(0,0,0,.24)'; sr.lineWidth = (ln.w + ln.j * 1.2) * s; path(sr, ln.p, 0, 0);   // pulido por tránsito: la ruta brilla más
            sc.strokeStyle = 'rgba(48,44,38,.045)'; sc.lineWidth = (ln.w + ln.j) * s; path(sc, ln.p, 0, 0);
            for (let k = 0; k < ln.n; k++) { const o = (r() - 0.5) * 2 * ln.j, P = jit(ln.p, 0.2), gauge = 0.88 + r() * 0.26, a = 0.1 + r() * 0.17, lw = Math.max(1.2, (0.06 + r() * 0.08) * s);
                tg.strokeStyle = `rgba(22,20,18,${a})`; tg.lineWidth = lw; tg.setLineDash([(5 + r() * 20) * s, (0.3 + r() * 3) * s]); tg.lineDashOffset = r() * 40 * s;
                path(tg, P, o - gauge / 2, 0); path(tg, P, o + gauge / 2, 0);
                if (r() < 0.3) { tg.lineWidth = lw * 1.5; tg.strokeStyle = `rgba(22,20,18,${a * 0.55})`; path(tg, P, o + (r() - 0.5) * 0.2, 0); } }   // rueda motriz
            tg.setLineDash([]);
            for (let k = 0; k < Math.ceil(ln.n / 4); k++) { const o = (r() - 0.5) * 2 * ln.j, P = jit(ln.p, 0.12), gauge = 0.92 + r() * 0.18;   // rastros finos de caucho negro
                g.setLineDash([(0.5 + r() * 3.5) * s, (1 + r() * 9) * s]); g.lineDashOffset = r() * 20 * s; g.strokeStyle = `rgba(10,10,10,${0.1 + r() * 0.16})`; g.lineWidth = Math.max(0.8, (0.016 + r() * 0.022) * s); path(g, P, o - gauge / 2, 0); path(g, P, o + gauge / 2, 0);
                gr.setLineDash([(2 + r() * 9) * s, (1 + r() * 6) * s]); gr.strokeStyle = 'rgba(255,255,255,.14)'; gr.lineWidth = Math.max(2, 0.06 * s); path(gr, P, o - gauge / 2, 0); }
            g.setLineDash([]); gr.setLineDash([]); });
        L.turns.forEach(([tx, tz]) => { for (let k = 0; k < 20; k++) { const rad = (1.4 + r() * 2.8) * s, a0 = r() * 6.28, cx = X(tx + (r() - 0.5) * 2), cz = Z(tz + (r() - 0.5) * 2), sw = 0.5 + r() * 1.2, gauge = (0.9 + r() * 0.2) * s;   // vueltas cerradas: arcos de caucho en par
            [0, gauge].forEach(dr => { g.strokeStyle = `rgba(12,12,12,${0.12 + r() * 0.2})`; g.lineWidth = Math.max(0.8, (0.03 + r() * 0.04) * s); g.beginPath(); g.arc(cx, cz, rad + dr, a0, a0 + sw); g.stroke(); tg.strokeStyle = `rgba(22,20,18,${0.12 + r() * 0.14})`; tg.lineWidth = Math.max(1.2, 0.11 * s); tg.beginPath(); tg.arc(cx, cz, rad + dr, a0 - 0.3, a0 + sw + 0.4); tg.stroke(); }); } });
        { const mw = Math.ceil(W / 2.5), mh = Math.ceil(D / 2.5), MK = cv(mw, mh), gm = MK.getContext('2d'), im = gm.createImageData(mw, mh); for (let i = 0; i < mw * mh; i++) { const v = r(); im.data[i * 4 + 3] = 255 * (0.3 + 0.7 * v); } gm.putImageData(im, 0, 0);
          tg.save(); tg.setTransform(1, 0, 0, 1, 0, 0); tg.globalCompositeOperation = 'destination-in'; tg.imageSmoothingEnabled = true; tg.drawImage(MK, 0, 0, TR.c.width, TR.c.height); tg.restore(); }   // la opacidad de las huellas sube y baja a lo largo del recorrido
        // 4) frente de andenes: más mugre (polvo y lluvia que entran desde los tráileres)
        L.docks.forEach(xd => { blob(sc, xd, D / 2 - 1, 4.5, '40,36,30', 0.16); blob(sr, xd, D / 2 - 1, 4, '255,255,255', 0.3); });
        g.imageSmoothingEnabled = gr.imageSmoothingEnabled = true; g.drawImage(SC.c, 0, 0, cw, ch); g.drawImage(MC.c, 0, 0, cw, ch); g.drawImage(TR.c, 0, 0, cw, ch); gr.drawImage(SR.c, 0, 0, cw, ch);
        // 5) oclusión ambiental de contacto horneada: unión piso-muro, bajo los racks, pies de los postes y bases de columnas
        { const ao = (x0, y0, x1, y1, a) => { const gg = g.createLinearGradient(x0, y0, x1, y1); gg.addColorStop(0, `rgba(14,14,16,${a})`); gg.addColorStop(0.5, `rgba(14,14,16,${a * 0.42})`); gg.addColorStop(1, 'rgba(14,14,16,0)'); return gg; };
          const e0 = 0.27 * s, e1 = 1.9 * s;   // cara interior del muro (0.25 m) → 1.35 m
          [[e0, 0, e1, 0, e0, 0, e1 - e0, ch], [cw - e0, 0, cw - e1, 0, cw - e1, 0, e1 - e0, ch], [0, e0, 0, e1, 0, e0, cw, e1 - e0], [0, ch - e0, 0, ch - e1, 0, ch - e1, cw, e1 - e0]].forEach(([x0, y0, x1, y1, rx, ry, rw, rh]) => { g.fillStyle = ao(x0, y0, x1, y1, 0.7); g.fillRect(rx, ry, rw, rh); });
          { const e2 = 0.12 * s; [[e0, 0, e0 + e2, 0, e0, 0, e2, ch], [cw - e0, 0, cw - e0 - e2, 0, cw - e0 - e2, 0, e2, ch], [0, e0, 0, e0 + e2, 0, e0, cw, e2], [0, ch - e0, 0, ch - e0 - e2, 0, ch - e0 - e2, cw, e2]].forEach(([x0, y0, x1, y1, rx, ry, rw, rh]) => { g.fillStyle = ao(x0, y0, x1, y1, 0.5); g.fillRect(rx, ry, rw, rh); }); }   // línea de contacto al pie del zoclo
          g.fillStyle = 'rgba(14,14,16,.5)'; g.fillRect(0, 0, e0, ch); g.fillRect(cw - e0, 0, e0, ch); g.fillRect(0, 0, cw, e0); g.fillRect(0, ch - e0, cw, e0);
          const dot = (x, z, rad, a) => { const gg = g.createRadialGradient(X(x), Z(z), 0, X(x), Z(z), rad * s); gg.addColorStop(0, `rgba(12,12,14,${a})`); gg.addColorStop(0.4, `rgba(12,12,14,${a * 0.5})`); gg.addColorStop(1, 'rgba(12,12,14,0)'); g.fillStyle = gg; g.fillRect(X(x) - rad * s, Z(z) - rad * s, 2 * rad * s, 2 * rad * s); };
          (L.rackRows || []).forEach(([rx, z0, n, bay, dep]) => { const gg = g.createLinearGradient(X(rx - dep / 2 - 0.5), 0, X(rx + dep / 2 + 0.5), 0); gg.addColorStop(0, 'rgba(14,14,16,0)'); gg.addColorStop(0.2, 'rgba(14,14,16,.2)'); gg.addColorStop(0.5, 'rgba(14,14,16,.26)'); gg.addColorStop(0.8, 'rgba(14,14,16,.2)'); gg.addColorStop(1, 'rgba(14,14,16,0)');
              g.fillStyle = gg; g.fillRect(X(rx - dep / 2 - 0.5), Z(z0 - 0.3), (dep + 1) * s, (n * bay + 0.6) * s);
              for (let k = 0; k <= n; k++) [-1, 1].forEach(sd => dot(rx + sd * (dep / 2 - 0.05), z0 + k * bay, 0.42, 0.55)); });
          (L.cols || []).forEach(([x, z]) => dot(x, z, 1.1, 0.75)); }
        // 6) manchas de aceite y fluido hidráulico (oscuras, con aureola y gotas; brillantes en rugosidad)
        // 6) manchas de aceite y fluido hidráulico: contornos irregulares (armónicos aleatorios), núcleo saturado, orla más oscura, halo limpio y gotas/escurrimientos;
        //    tamaños de 10 cm a 1.8 m; en la rugosidad, película lisa (canal B) → brilla más que el concreto
        const blot = (G, cx, cy, R, el, rot, seed) => { const rr = rng(seed), H = []; for (let k = 2; k < 9; k++) H.push([k, (rr() - 0.5) * 0.9 / k * (k < 4 ? 1.6 : 1), rr() * 6.28]);
            G.beginPath(); for (let i = 0; i <= 72; i++) { const a = i / 72 * 6.2832; let f = 1; H.forEach(([k, am, ph]) => f += am * Math.sin(k * a + ph)); const rad = R * Math.max(0.25, f); const px = Math.cos(a) * rad, py = Math.sin(a) * rad * el;
                const X2 = cx + px * Math.cos(rot) - py * Math.sin(rot), Y2 = cy + px * Math.sin(rot) + py * Math.cos(rot); i ? G.lineTo(X2, Y2) : G.moveTo(X2, Y2); } G.closePath(); };
        const oil = (x, z, sz) => { const n = 1 + Math.floor(r() * 4), dirA = r() * 6.28; for (let k = 0; k < n; k++) { const ox = x + (k ? (r() - 0.5) * sz * 1.4 : 0), oz = z + (k ? (r() - 0.5) * sz * 1.4 : 0), R = (k ? 0.12 + r() * 0.35 : 0.3 + r() * 0.4) * sz * s, el = 0.45 + r() * 0.55, rot = r() * 3.14, sd = Math.floor(r() * 1e6), a = 0.2 + r() * 0.25, cx = X(ox), cy = Z(oz);
                g.save(); blot(g, cx, cy, R * 1.35, el, rot, sd + 7); g.fillStyle = `rgba(150,146,138,${0.05 + r() * 0.05})`; g.fill(); g.restore();   // halo: el solvente limpió el polvo alrededor
                blot(g, cx, cy, R, el, rot, sd); const gg = g.createRadialGradient(cx, cy, 0, cx, cy, R * 1.2); gg.addColorStop(0, `rgba(20,17,12,${a * 1.15})`); gg.addColorStop(0.6, `rgba(30,25,18,${a * 0.75})`); gg.addColorStop(1, `rgba(34,28,20,${a * 0.5})`); g.fillStyle = gg; g.fill();
                g.strokeStyle = `rgba(14,12,8,${a * 0.9})`; g.lineWidth = Math.max(1, 0.025 * s); g.stroke();   // orla de secado (más oscura)
                if (r() < 0.6) { blot(g, cx + (r() - 0.5) * R * 0.5, cy + (r() - 0.5) * R * 0.5, R * (0.25 + r() * 0.3), el, rot, sd + 3); g.fillStyle = `rgba(12,10,6,${a})`; g.fill(); }   // charco fresco al centro
                gr.save(); gr.globalCompositeOperation = 'multiply'; blot(gr, cx, cy, R * 1.02, el, rot, sd); gr.fillStyle = `rgba(255,255,${Math.floor(r() * 50)},1)`; gr.fill(); gr.restore(); }
            for (let k = 0; k < 6 + r() * 14; k++) { const d = sz * (0.4 + r() * 1.6), a = dirA + (r() - 0.5) * 1.2, px = X(x + Math.cos(a) * d), pz = Z(z + Math.sin(a) * d), rad = Math.max(0.8, (0.01 + r() * 0.035) * s);   // gotas en la dirección de salida del montacargas
                g.fillStyle = `rgba(18,15,10,${0.25 + r() * 0.35})`; g.beginPath(); g.ellipse(px, pz, rad, rad * (0.6 + r() * 0.4), a, 0, 6.29); g.fill(); gr.save(); gr.globalCompositeOperation = 'multiply'; gr.fillStyle = 'rgba(255,255,30,1)'; gr.beginPath(); gr.arc(px, pz, rad, 0, 6.29); gr.fill(); gr.restore(); } };
        const oilSpots = L.oil.slice(); if (esc === 'generico' && W === 60 && D === 90) { oilSpots.push([22.5, 40], [21.6, 41.2], [23.4, 39.7], [26, 36.8], [25.2, 37.1]);   // estacionamiento y cargador
            [-17.025, -4.675, 7.675, 20.025].forEach(cx => oilSpots.push([cx + (r() - 0.5) * 2.5, 2.5 + r() * 2], [cx + (r() - 0.5) * 2.5, -39.5 - r() * 1.5])); }   // frente a los racks (donde se detienen a elevar)
        oilSpots.forEach(([x, z]) => oil(x, z, 0.25 + r() * r() * 1.6)); for (let i = 0; i < 26; i++) { const ln = L.lanes[Math.floor(r() * L.lanes.length)], p = ln.p[Math.floor(r() * ln.p.length)]; oil(p[0] + (r() - 0.5) * 2, p[1] + (r() - 0.5) * 3, 0.1 + r() * 0.35); }
        // 7) grietas finas (desde juntas y esquinas) y parches de reparación
        for (let i = 0; i < (q ? 34 : 16); i++) { let x = -W / 2 + 6 * Math.round(r() * W / 6), z = (r() - 0.5) * D; if (r() < 0.5) { x = (r() - 0.5) * W; z = -D / 2 + 6 * Math.round(r() * D / 6); } let a = r() * 6.28; g.strokeStyle = `rgba(22,22,20,${0.25 + r() * 0.3})`; g.lineWidth = Math.max(0.7, 0.012 * s); g.beginPath(); g.moveTo(X(x), Z(z)); const n = 8 + Math.floor(r() * 18);
            for (let k = 0; k < n; k++) { a += (r() - 0.5) * 0.9; x += Math.cos(a) * (0.08 + r() * 0.25); z += Math.sin(a) * (0.08 + r() * 0.25); g.lineTo(X(x), Z(z)); } g.stroke(); }
        for (let i = 0; i < 6; i++) { const x = (r() - 0.5) * (W - 6), z = (r() - 0.5) * (D - 6), w = 0.8 + r() * 2.2, d = 0.6 + r() * 1.6; g.fillStyle = `rgba(${r() < 0.5 ? '40,38,34' : '235,232,225'},${0.06 + r() * 0.06})`; g.fillRect(X(x), Z(z), w * s, d * s); g.strokeStyle = 'rgba(30,30,28,.35)'; g.lineWidth = Math.max(1, 0.012 * s); g.strokeRect(X(x), Z(z), w * s, d * s); gr.fillStyle = 'rgba(255,255,255,.25)'; gr.fillRect(X(x), Z(z), w * s, d * s); }
        // 8) grano fino
        { const img = g.getImageData(0, 0, cw, ch), d = img.data; for (let i = 0; i < d.length; i += 4) { const n = (r() - 0.5) * 7; d[i] += n; d[i + 1] += n; d[i + 2] += n; } g.putImageData(img, 0, 0); }
        const tc = mkTex(C, false), tr = mkTex(RR.c, false); tc.wrapS = tc.wrapT = tr.wrapS = tr.wrapT = THREE.ClampToEdgeWrapping; NV.tex[key] = { color: tc, rough: tr }; return NV.tex[key]; }

    // ---------- reflejo planar del piso (sólo calidad alta) ----------
    // Antes de cada cuadro (scene.onBeforeRender) la escena se dibuja espejada respecto a y = 0 en un objetivo a ~42 % de resolución con mipmaps.
    // Un plano de recorte oblicuo en y = 0.025 deja fuera la pintura y los rótulos del piso. El piso y la pintura lo muestrean borroso según su rugosidad.
    function pisoReflejo(floor) { if (nvQ() !== 2 || NV.reflejo) return NV.reflejo || null; try { let sc = floor; while (sc.parent) sc = sc.parent; if (!sc.isScene) return null;
            const U = { uNvRefl: { value: null }, uNvReflTM: { value: new THREE.Matrix4() }, uNvReflOn: { value: 0 }, uNvReflPx: { value: new THREE.Vector2(1 / 512, 1 / 256) }, uNvReflI: { value: 3.6 } }, dummy = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1, THREE.RGBAFormat); dummy.needsUpdate = true;
            const rt = new THREE.WebGLRenderTarget(512, 256, { minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, format: THREE.RGBAFormat, encoding: THREE.sRGBEncoding, depthBuffer: true, stencilBuffer: false });
            rt.texture.generateMipmaps = true; U.uNvRefl.value = rt.texture;
            const vc = new THREE.PerspectiveCamera(), cp = new THREE.Vector3(), la = new THREE.Vector3(), rot = new THREE.Matrix4(), pl = new THREE.Plane(), clip = new THREE.Vector4(), q4 = new THREE.Vector4(), up = new THREE.Vector3(0, 1, 0), v2 = new THREE.Vector2(), p0 = new THREE.Vector3(0, 0.025, 0);
            const R = NV.reflejo = { U, rt, on: true, busy: false, escala: 0.42 }, prev = sc.onBeforeRender;
            sc.onBeforeRender = function (rd, scn, cam) { if (prev) { try { prev.apply(this, arguments); } catch (e) { } }
                if (R.busy) return; U.uNvReflOn.value = 0;
                if (!R.on || nvQ() !== 2 || !floor.visible || !cam || !cam.isPerspectiveCamera || (typeof renderer !== 'undefined' && rd !== renderer) || rd.getScissorTest() || (rd.xr && rd.xr.isPresenting)) return;
                const prevT = rd.getRenderTarget(); if (prevT && (prevT.isWebGLCubeRenderTarget || prevT === rt)) return;
                cp.setFromMatrixPosition(cam.matrixWorld); if (cp.y < 0.12) return;
                rd.getDrawingBufferSize(v2); const k = (typeof QADAPT !== 'undefined' && QADAPT.scale < 0.85) ? 0.3 : R.escala, w = Math.max(96, Math.round(v2.x * k)), h = Math.max(64, Math.round(v2.y * k)); if (rt.width !== w || rt.height !== h) { rt.setSize(w, h); U.uNvReflPx.value.set(1 / w, 1 / h); }
                rot.extractRotation(cam.matrixWorld); la.set(0, 0, -1).applyMatrix4(rot).add(cp);
                vc.position.set(cp.x, -cp.y, cp.z); vc.up.set(0, 1, 0).applyMatrix4(rot); vc.up.y = -vc.up.y; vc.lookAt(la.x, -la.y, la.z);
                vc.fov = cam.fov; vc.aspect = cam.aspect; vc.near = cam.near; vc.far = Math.min(cam.far, 110); vc.zoom = cam.zoom || 1; vc.updateProjectionMatrix(); vc.updateMatrixWorld();
                U.uNvReflTM.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(vc.projectionMatrix).multiply(vc.matrixWorldInverse);
                pl.setFromNormalAndCoplanarPoint(up, p0); pl.applyMatrix4(vc.matrixWorldInverse); clip.set(pl.normal.x, pl.normal.y, pl.normal.z, pl.constant);   // recorte oblicuo (todo lo que está bajo el piso queda fuera)
                const P = vc.projectionMatrix.elements; q4.set((Math.sign(clip.x) + P[8]) / P[0], (Math.sign(clip.y) + P[9]) / P[5], -1, (1 + P[10]) / P[14]); clip.multiplyScalar(2 / clip.dot(q4)); P[2] = clip.x; P[6] = clip.y; P[10] = clip.z + 1; P[14] = clip.w;
                R.busy = true; const au = rd.shadowMap.autoUpdate, xr = rd.xr.enabled; floor.visible = false; rd.shadowMap.autoUpdate = false; rd.xr.enabled = false;
                U.uNvRefl.value = dummy;   // la pintura del piso no debe leer el objetivo mientras se escribe (lazo de retroalimentación)
                const rkH = (typeof RKL !== 'undefined' && RKL.meshes) ? RKL.meshes.filter(m => m.visible) : []; rkH.forEach(m => { m.visible = false; });   // la carga de los racks no entra al reflejo (casi no se nota y es la mitad de los triángulos)
                try { rd.setRenderTarget(rt); rd.render(scn, vc); } catch (e) { } rkH.forEach(m => { m.visible = true; }); U.uNvRefl.value = rt.texture;
                rd.setRenderTarget(prevT); rd.shadowMap.autoUpdate = au; rd.xr.enabled = xr; floor.visible = true; R.busy = false; U.uNvReflOn.value = 1; };
            return R; } catch (e) { console.warn('[SIM] reflejo del piso:', e.message); return null; } }
    // inyecta el muestreo del reflejo planar en un MeshStandardMaterial (piso, pintura y rótulos): rr = rugosidad del reflejo, mask = 0..1, dist = desplazamiento de UV
    function reflShader(sh, rr, mask, dist) { const R = NV.reflejo; if (!R) return; Object.assign(sh.uniforms, R.U);
        sh.vertexShader = 'uniform mat4 uNvReflTM;\nvarying vec4 vNvRefl;\n' + sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n vNvRefl = uNvReflTM * modelMatrix * vec4(transformed, 1.0);');
        sh.fragmentShader = 'uniform sampler2D uNvRefl;\nuniform float uNvReflOn;\nuniform float uNvReflI;\nuniform vec2 uNvReflPx;\nvarying vec4 vNvRefl;\n' + sh.fragmentShader.replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
            { float nvRR = clamp(${rr}, 0.02, 1.0); vec2 nvRuv = vNvRefl.xy / vNvRefl.w + ${dist || 'vec2(0.0)'};
              float nvEd = smoothstep(0.0, 0.04, nvRuv.x) * smoothstep(1.0, 0.96, nvRuv.x) * smoothstep(0.0, 0.03, nvRuv.y) * smoothstep(1.0, 0.97, nvRuv.y);
              float nvBi = 1.0 + nvRR * 5.5; vec2 nvPx = uNvReflPx * (1.2 + nvRR * 14.0);   // desenfoque casi isótropo (sin vetas verticales)
              vec3 nvRc = sRGBToLinear(texture2D(uNvRefl, nvRuv, nvBi)).rgb * 0.28
                + (sRGBToLinear(texture2D(uNvRefl, nvRuv + nvPx * vec2(1.0, 1.35), nvBi)).rgb + sRGBToLinear(texture2D(uNvRefl, nvRuv - nvPx * vec2(1.0, 1.35), nvBi)).rgb
                +  sRGBToLinear(texture2D(uNvRefl, nvRuv + nvPx * vec2(1.5, -0.9), nvBi)).rgb + sRGBToLinear(texture2D(uNvRefl, nvRuv - nvPx * vec2(1.5, -0.9), nvBi)).rgb
                +  sRGBToLinear(texture2D(uNvRefl, nvRuv + nvPx * vec2(0.0, 1.9), nvBi + 0.7)).rgb + sRGBToLinear(texture2D(uNvRefl, nvRuv - nvPx * vec2(0.0, 1.9), nvBi + 0.7)).rgb) * 0.12;
              vec3 nvBr = BRDF_Specular_GGX_Environment(geometry.viewDir, geometry.normal, vec3(0.04), nvRR);
              float nvGr = 1.0 - clamp(dot(geometry.normal, geometry.viewDir), 0.0, 1.0); nvBr *= 1.0 - 0.55 * nvGr * nvGr;   // Fresnel rasante contenido: el primer plano no se vuelve lechoso
              vec3 nvSpc = nvRc * nvBr * uNvReflI; nvSpc = nvSpc / (1.0 + nvSpc * 2.2);   // compresión suave: sin brillos quemados
              reflectedLight.indirectSpecular = mix(reflectedLight.indirectSpecular, nvSpc, uNvReflOn * nvEd * clamp(${mask}, 0.0, 1.0)); }`); }

    window.navePisoPBR = function (floor, W, D, esc) { try { const M = pisoMacro(W, D, esc || 'generico'), mat = floor.material; const R = pisoReflejo(floor);
            mat.roughness = 1; mat.metalness = 0.0; mat.color.setRGB(0.72, 0.72, 0.71); mat.userData.nave = true; mat.envMapIntensity = 0.42; mat.extensions = mat.extensions || {}; mat.extensions.derivatives = true;
            mat.onBeforeCompile = sh => { sh.uniforms.uNvMac = { value: M.color }; sh.uniforms.uNvRgh = { value: M.rough }; sh.uniforms.uNvNoise = { value: noiseTex() }; sh.uniforms.uNvSize = { value: new THREE.Vector2(W, D) }; sh.uniforms.uNvLamp = { value: NV.lamp || new THREE.Vector4(-W / 2 + 8, D / 2 - 8, 10, 10) };
                sh.vertexShader = 'varying vec2 vNvUv;\n' + sh.vertexShader.replace('#include <uv_vertex>', '#include <uv_vertex>\n vNvUv = uv;');
                sh.fragmentShader = 'uniform vec4 uNvLamp;\nuniform sampler2D uNvMac;\nuniform sampler2D uNvRgh;\nuniform sampler2D uNvNoise;\nuniform vec2 uNvSize;\nvarying vec2 vNvUv;\n' + sh.fragmentShader
                    .replace('#include <map_fragment>', `
                    vec2 nvW = vNvUv * uNvSize;
                    #ifdef USE_MAP
                      vec4 texelColor = texture2D( map, vUv );
                      vec4 nvT2 = texture2D( map, mat2(0.8, -0.6, 0.6, 0.8) * vUv * 0.57 + vec2(0.31, 0.77) );
                      float nvMix = smoothstep(0.3, 0.7, texture2D(uNvNoise, nvW / 23.0).g);
                      texelColor = mix(texelColor, nvT2, nvMix);
                      texelColor = mapTexelToLinear( texelColor );
                      diffuseColor *= texelColor;
                    #endif
                    diffuseColor.rgb *= texture2D(uNvMac, vNvUv).rgb * 2.0;
                    // juntas de corte (cada 6 m): sellador gris-negro de 6 mm, labios biselados con desportilladuras ocasionales, halo de mugre y antialias por cobertura
                    vec2 nvC = nvW / 6.0 + 0.5; vec2 nvFr = fract(nvC) - 0.5; vec2 nvG = abs(nvFr) * 6.0; vec2 nvFw = max(fwidth(nvW), vec2(1e-4));
                    vec2 nvCh = vec2(smoothstep(0.62, 0.92, texture2D(uNvNoise, vec2(nvW.y * 0.17, floor(nvC.x) * 0.37)).r), smoothstep(0.62, 0.92, texture2D(uNvNoise, vec2(nvW.x * 0.17, floor(nvC.y) * 0.37 + 0.5)).g));
                    vec2 nvHw = 0.006 + 0.016 * nvCh;
                    vec2 nvAA = clamp(vec2(0.010) / nvFw, 0.0, 1.0);
                    vec2 nvCore = clamp((0.0042 - nvG) / nvFw + 0.5, 0.0, 1.0) * clamp(vec2(0.014) / nvFw, 0.0, 1.0);
                    vec2 nvRim = clamp((nvHw - nvG) / nvFw + 0.5, 0.0, 1.0) * clamp(nvHw * 2.0 / nvFw, 0.0, 1.0);
                    vec2 nvHalo = (1.0 - smoothstep(0.0, 0.1, nvG)) * clamp(0.1 / nvFw, 0.0, 1.0);
                    float nvJ = max(nvCore.x, nvCore.y), nvChip = max(nvRim.x, nvRim.y) * (1.0 - nvJ), nvHl = max(nvHalo.x, nvHalo.y);
                    vec3 nvTiltW = vec3(-sign(nvFr.x) * (1.0 - smoothstep(0.0, nvHw.x + 0.006, nvG.x)) * nvAA.x, 0.0, sign(nvFr.y) * (1.0 - smoothstep(0.0, nvHw.y + 0.006, nvG.y)) * nvAA.y) * 0.9;
                    float nvSp = (1.0 - smoothstep(0.0, 0.05, min(nvG.x, nvG.y))) * smoothstep(0.6, 0.8, texture2D(uNvNoise, nvW * 0.31).r);
                    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.085, 0.084, 0.082), nvJ * 0.9);
                    diffuseColor.rgb *= mix(1.0, 0.86, nvChip) * (1.0 - 0.12 * nvHl) * (1.0 - 0.2 * nvSp);`)
                    .replace('#include <roughnessmap_fragment>', `
                    vec4 nvRT = texture2D(uNvRgh, vNvUv); float roughnessFactor = roughness; float nvRg = mix(0.12, 0.95, nvRT.r);
                    float nvOil = clamp(1.0 - nvRT.b / max(nvRT.g, 0.02), 0.0, 1.0);   // canal B: manchas de aceite (película brillante)
                    #ifdef USE_ROUGHNESSMAP
                      vec4 texelRoughness = texture2D( roughnessMap, vUv ); float nvMicro = 0.82 + 0.36 * texelRoughness.g;
                    #else
                      float nvMicro = 1.0;
                    #endif
                    float nvRr = clamp(0.2 + nvRg * 0.5 * nvMicro, 0.3, 0.8);   // rugosidad del reflejo: ≈0.35 en las rutas pulidas por tránsito, ≈0.5 en general, mate en bordes, polvo y esquinas
                    vec2 nvE2 = min(nvW, uNvSize - nvW); float nvWd = min(nvE2.x, nvE2.y) - 0.25;   // distancia a la cara interior del muro
                    nvRr = mix(nvRr, 0.85, 1.0 - smoothstep(0.2, 2.2, nvWd));
                    float nvOilE = nvOil * (1.0 - nvOil) * 4.0;
                    nvRr = mix(nvRr, 0.1, nvOil); nvRr = mix(nvRr, 1.0, max(max(nvJ, nvChip * 0.7), nvSp));
                    float nvRm = (1.0 - max(nvJ, nvChip * 0.6)) * smoothstep(0.05, 1.4, nvWd) * (0.55 + 0.45 * smoothstep(0.25, 0.75, nvRT.r * -1.0 + 1.0) + 0.45 * nvOil);   // sin reflejo en el contacto muro-piso; más brillo donde el tráfico pule
                    roughnessFactor = max(nvRr + 0.16, 0.5);   // luces directas con lóbulo amplio: sin brillos quemados
                    roughnessFactor = clamp(mix(roughnessFactor, 0.36, nvOil * 0.8), 0.3, 1.0);`)
                    .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
                    normal = normalize(normal + (viewMatrix * vec4(nvTiltW, 0.0)).xyz);`)
                    .replace('#include <aomap_fragment>', `#include <aomap_fragment>
                    { // charcos de luz bajo cada campana industrial (rejilla de luminarias) y caída entre ellas; contacto oscuro al pie de los muros
                      vec2 nvL = nvW - uNvSize * 0.5 - uNvLamp.xy; vec2 nvLc = nvL - uNvLamp.zw * floor(nvL / uNvLamp.zw + 0.5);
                      float nvPd = dot(nvLc, nvLc); float nvPool = exp(-nvPd / 5.0) * 0.75 + exp(-nvPd / 16.0) * 0.3;
                      float nvCt = mix(0.4, 1.0, smoothstep(0.0, 0.55, nvWd)) * mix(0.82, 1.0, smoothstep(0.3, 1.6, nvWd));
                      float nvLit = (0.56 + 0.95 * nvPool) * nvCt;
                      reflectedLight.directDiffuse *= nvLit; reflectedLight.indirectDiffuse *= nvLit;
                      reflectedLight.directSpecular *= nvCt; reflectedLight.indirectSpecular *= nvCt;
                      // película de aceite: borde iridiscente leve sobre el reflejo
                      vec3 nvIr = 0.5 + 0.5 * cos(6.2832 * (texture2D(uNvNoise, nvW * 0.9).r * 1.6 + nvOil * 0.8 + vec3(0.0, 0.33, 0.67)));
                      reflectedLight.indirectSpecular *= mix(vec3(1.0), 0.45 + nvIr * 1.3, clamp(nvOilE, 0.0, 1.0) * 0.55);
                    }`);
                if (R) reflShader(sh, 'nvRr', 'nvRm', 'nvTiltW.xz * vec2(0.012, -0.012) + (texture2D(uNvNoise, nvW * 0.6).rg - 0.5) * (0.003 + 0.022 * nvRr)'); };
            mat.customProgramCacheKey = () => 'navePiso' + (R ? 'R' : ''); mat.needsUpdate = true; return true; } catch (e) { console.warn('[SIM] piso PBR:', e.message); return false; } };

    // ---------- pintura de seguridad con desgaste (una textura compartida; UV escaladas por línea → se fusiona en una sola malla) ----------
    // u = ancho completo de la franja (0..1, bordes irregulares en u = 0 y 1); v = 1.6 m por mosaico
    function pinturaTex() { if (NV.tex.pint) return NV.tex.pint; const W = 256, H = 1024, pm = H / 1.6, c = cv(W, H), g = c.getContext('2d'), r = rng(909);
        g.fillStyle = '#ffffff'; g.fillRect(0, 0, W, H);
        for (let i = 0; i < 60; i++) { const x = r() * W, y = r() * H, rad = (0.03 + r() * 0.12) * pm; const gg = g.createRadialGradient(x, y, 0, x, y, rad); const a = 0.05 + r() * 0.14; gg.addColorStop(0, `rgba(70,66,60,${a})`); gg.addColorStop(1, 'rgba(70,66,60,0)'); g.fillStyle = gg; g.fillRect(x - rad, y - rad, rad * 2, rad * 2); }   // mugre
        const bands = []; for (let i = 0; i < 2; i++) bands.push([(i + 0.2 + r() * 0.6) * H / 2, (0.08 + r() * 0.1) * pm]);   // cruces de llantas (dos por mosaico)
        bands.forEach(([y, hh]) => { const gg = g.createLinearGradient(0, y - hh, 0, y + hh); gg.addColorStop(0, 'rgba(30,28,25,0)'); gg.addColorStop(0.5, `rgba(30,28,25,${0.16 + r() * 0.14})`); gg.addColorStop(1, 'rgba(30,28,25,0)'); g.fillStyle = gg; g.fillRect(0, y - hh, W, hh * 2); });   // hule y polvo en el rodado
        for (let i = 0; i < 14; i++) { g.strokeStyle = `rgba(25,25,25,${0.04 + r() * 0.1})`; g.lineWidth = 3 + r() * 12; const y = r() * H; g.beginPath(); g.moveTo(0, y); g.lineTo(W, y + (r() - 0.5) * 50); g.stroke(); }   // huellas finas
        g.globalCompositeOperation = 'destination-out';
        bands.forEach(([y, hh], bi) => { const n = bi ? 160 + r() * 160 : 320 + r() * 260; for (let k = 0; k < n; k++) { const t = (r() + r() + r()) / 3 - 0.5, yy = y + t * hh * 2.2, xx = r() * W; g.fillStyle = `rgba(0,0,0,${0.35 + r() * 0.65})`; g.beginPath(); g.ellipse(xx, yy, 1 + r() * 4, 0.8 + r() * 2.4, 0, 0, 6.29); g.fill(); } });   // pintura gastada por el paso de llantas
        for (let y = 0; y < H; y += 4 + r() * 12) [0, W].forEach(x0 => { if (r() < 0.5) { g.fillStyle = '#000'; g.beginPath(); g.ellipse(x0, y, 2 + r() * (r() < 0.1 ? 18 : 7), 3 + r() * 14, 0, 0, 6.29); g.fill(); } });   // bordes irregulares (rodillo, concreto poroso)
        for (let i = 0; i < 22; i++) { const x = r() * W, y = r() * H, n = 4 + Math.floor(r() * 6), rad = 2 + r() * 7; g.fillStyle = '#000'; g.beginPath(); for (let k = 0; k < n; k++) { const a = k / n * 6.283, rr = rad * (0.4 + r() * 0.8); g.lineTo(x + Math.cos(a) * rr * 1.4, y + Math.sin(a) * rr); } g.fill(); }   // pintura levantada (desprendimientos)
        g.globalCompositeOperation = 'source-over'; const t = mkTex(c, true); t.wrapS = THREE.ClampToEdgeWrapping; NV.tex.pint = t; return t; }
    window.navePinturaMat = function (color) { const k = 'pint' + color; if (NV.mats[k]) return NV.mats[k]; const m = new THREE.MeshStandardMaterial({ color: lin(color).multiplyScalar(color === 0xffffff ? 0.74 : 0.9), map: pinturaTex(), roughness: 0.66, metalness: 0, alphaTest: 0.5, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1, envMapIntensity: 0.32 }); NV.mats[k] = m; return m; };   // epóxica semimate: sin reflejo planar (la pintura se lee siempre)
    window.naveUvPintura = function (geo, width, len) { const uv = geo.attributes.uv, ov = Math.random() * 10; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i), uv.getY(i) * len / 1.6 + ov); uv.needsUpdate = true; };
    // zonas pintadas (recepción, estacionamiento, staging): mismo objeto/material, sólo se corrige el color (lineal), sin autoiluminación que deslave, con desgaste
    window.navePintarZona = function (mesh) { try { const m = mesh.material, T = zonaTex(); m.color.convertSRGBToLinear(); m.color.lerp(new THREE.Color(m.color.r * 0.3 + m.color.g * 0.59 + m.color.b * 0.11, m.color.r * 0.3 + m.color.g * 0.59 + m.color.b * 0.11, m.color.r * 0.3 + m.color.g * 0.59 + m.color.b * 0.11), 0.22).multiplyScalar(0.62); m.emissive.setRGB(0, 0, 0); m.map = T; m.roughness = 0.68; m.metalness = 0; m.opacity = 0.97; m.polygonOffset = true; m.polygonOffsetFactor = -1; m.polygonOffsetUnits = -1; m.envMapIntensity = 0.3; m.needsUpdate = true; } catch (e) { } };
    function zonaTex() { if (NV.tex.zona) return NV.tex.zona; const S = 512, c = cv(S, S), g = c.getContext('2d'), r = rng(313); g.fillStyle = '#fff'; g.fillRect(0, 0, S, S);
        for (let i = 0; i < 40; i++) { const x = r() * S, y = r() * S, rad = 10 + r() * 60, gg = g.createRadialGradient(x, y, 0, x, y, rad), a = 0.05 + r() * 0.12; gg.addColorStop(0, `rgba(60,56,50,${a})`); gg.addColorStop(1, 'rgba(60,56,50,0)'); g.fillStyle = gg; g.fillRect(x - rad, y - rad, rad * 2, rad * 2); }
        for (let i = 0; i < 4; i++) { const y = r() * S, hh = 16 + r() * 30, gg = g.createLinearGradient(0, y - hh, 0, y + hh); gg.addColorStop(0, 'rgba(30,28,25,0)'); gg.addColorStop(0.5, `rgba(30,28,25,${0.05 + r() * 0.07})`); gg.addColorStop(1, 'rgba(30,28,25,0)'); g.fillStyle = gg; g.fillRect(0, y - hh, S, hh * 2); }   // rodadas (difusas)
        g.globalCompositeOperation = 'destination-out'; for (let i = 0; i < 1100; i++) { const x = r() * S, y = r() * S; g.fillStyle = `rgba(0,0,0,${r() * 0.7})`; g.beginPath(); g.arc(x, y, 0.5 + r() * 1.8, 0, 6.29); g.fill(); }
        for (let y = 0; y < S; y += 3 + r() * 8) [0, S].forEach(e => { if (r() < 0.5) { g.fillStyle = '#000'; g.beginPath(); g.ellipse(e, y, 1 + r() * 3, 1.5 + r() * 4, 0, 0, 6.29); g.fill(); g.beginPath(); g.ellipse(y, e, 1.5 + r() * 4, 1 + r() * 3, 0, 0, 6.29); g.fill(); } });
        g.globalCompositeOperation = 'source-over'; const t = mkTex(c, true); t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; NV.tex.zona = t; return t; }
    // rotulado de piso: desgaste por tránsito (quita pintura con puntos y raspones) — el texto no cambia
    window.naveDesgasteRotulo = function (c) { try { const g = c.getContext('2d'), r = rng(c.width * 7 + c.height), W = c.width, H = c.height; g.save();
            g.globalCompositeOperation = 'source-atop'; for (let i = 0; i < 3; i++) { const x = (0.1 + r() * 0.8) * W, w = 30 + r() * 70, gg = g.createLinearGradient(x - w, 0, x + w, 0); gg.addColorStop(0, 'rgba(40,36,30,0)'); gg.addColorStop(0.5, `rgba(40,36,30,${0.12 + r() * 0.12})`); gg.addColorStop(1, 'rgba(40,36,30,0)'); g.fillStyle = gg; g.fillRect(x - w, 0, w * 2, H); }   // rodada de llanta que cruza el rótulo
            g.globalCompositeOperation = 'destination-out';
            for (let i = 0; i < 2; i++) { const x = (0.15 + r() * 0.7) * W, w = 20 + r() * 40; for (let k = 0; k < 220; k++) { const t = (r() + r()) / 2 - 0.5; g.fillStyle = `rgba(0,0,0,${0.25 + r() * 0.5})`; g.beginPath(); g.arc(x + t * w * 2, r() * H, 0.8 + r() * 2.2, 0, 6.29); g.fill(); } }   // desgaste local en el paso de llantas
            for (let i = 0; i < W * H / 9000; i++) { g.fillStyle = `rgba(0,0,0,${0.5 + r() * 0.5})`; g.beginPath(); g.arc(r() * W, r() * H, 0.6 + r() * 2, 0, 6.29); g.fill(); }   // poros
            for (let i = 0; i < 8; i++) { const x = r() * W, y = r() < 0.5 ? r() * H * 0.25 : H * (0.75 + r() * 0.25), n = 5, rad = 3 + r() * 8; g.fillStyle = '#000'; g.beginPath(); for (let k = 0; k < n; k++) { const a = k / n * 6.283, rr = rad * (0.4 + r() * 0.8); g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); } g.fill(); }   // pintura levantada en los bordes
            g.restore(); } catch (e) { } };
    window.naveRotuloMat = function (t) { const m = new THREE.MeshStandardMaterial({ map: t, transparent: true, depthWrite: false, roughness: 0.66, metalness: 0, envMapIntensity: 0.25, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }); m.color.setScalar(1.15); try { t.anisotropy = Math.min(16, renderer.capabilities.getMaxAnisotropy()); } catch (e) { } return m; };

    // ---------- columnas: perfil IPR con placa base, anclas y protector con franjas ----------
    // protector de columna de polietileno (u = vuelta completa, v = 1.0 m de alto; y = 0 del lienzo es la parte superior)
    function guardTex() { if (NV.tex.guard) return NV.tex.guard; const W = 1024, H = 256, c = cv(W, H), g = c.getContext('2d'), r = rng(1357);
        const gg0 = g.createLinearGradient(0, 0, 0, H); gg0.addColorStop(0, '#f4c51c'); gg0.addColorStop(1, '#e2b30c'); g.fillStyle = gg0; g.fillRect(0, 0, W, H);
        { const y0 = H * 0.06, y1 = H * 0.36, st = W / 24; g.save(); g.beginPath(); g.rect(0, y0, W, y1 - y0); g.clip(); g.fillStyle = '#141518';   // banda de franjas diagonales amarillo/negro (cinta reflejante)
          for (let x = -H; x < W + H; x += st * 2) { g.beginPath(); g.moveTo(x, y1); g.lineTo(x + st, y1); g.lineTo(x + st + (y1 - y0), y0); g.lineTo(x + (y1 - y0), y0); g.closePath(); g.fill(); }
          g.restore(); g.fillStyle = '#141518'; g.fillRect(0, y0 - 3, W, 3); g.fillRect(0, y1, W, 3); g.fillStyle = 'rgba(255,255,255,.1)'; g.fillRect(0, y0, W, 2); }
        for (let i = 0; i < 26; i++) { const x = r() * W, y = H * (0.45 + r() * 0.5), w = 20 + r() * 90; g.strokeStyle = `rgba(22,20,18,${0.25 + r() * 0.45})`; g.lineWidth = 2 + r() * 7; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + w / 2, y + (r() - 0.5) * 12, x + w, y + (r() - 0.5) * 18); g.stroke(); }   // marcas de hule de llantas
        for (let i = 0; i < 60; i++) { const x = r() * W, y = H * (0.3 + r() * 0.68); g.strokeStyle = `rgba(${r() < 0.5 ? '255,240,190' : '120,100,40'},${0.35 + r() * 0.4})`; g.lineWidth = 0.6 + r() * 1.6; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (r() - 0.3) * 50, y + (r() - 0.5) * 6); g.stroke(); }   // raspones de horquillas
        const gg = g.createLinearGradient(0, H, 0, H * 0.55); gg.addColorStop(0, 'rgba(45,38,28,.55)'); gg.addColorStop(1, 'rgba(45,38,28,0)'); g.fillStyle = gg; g.fillRect(0, 0, W, H);   // mugre en la base
        { const img = g.getImageData(0, 0, W, H), d = img.data; for (let k = 0; k < d.length; k += 4) { const n = (r() - 0.5) * 9; d[k] += n; d[k + 1] += n; d[k + 2] += n; } g.putImageData(img, 0, 0); }
        const t = mkTex(c, true); NV.tex.guard = t; return t; }
    // pintura de la columna: variación de tono, escurrimientos, polvo en la parte baja y raspones con acero expuesto a la altura de las horquillas (coordenadas de mundo)
    function steelWear(m) { m.onBeforeCompile = sh => { sh.uniforms.uNvNoise = { value: noiseTex() };
            sh.vertexShader = 'varying vec3 vNvWp;\n' + sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n vNvWp = (modelMatrix * vec4(transformed, 1.0)).xyz;');
            sh.fragmentShader = 'uniform sampler2D uNvNoise;\nvarying vec3 vNvWp;\n' + sh.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
                float nvU = vNvWp.x + vNvWp.z; float nvA = texture2D(uNvNoise, vec2(nvU * 1.3, vNvWp.y * 0.08)).r, nvB = texture2D(uNvNoise, vec2(nvU * 4.0, vNvWp.y * 0.9)).g;
                float nvDust = 1.0 - smoothstep(0.0, 2.6, vNvWp.y); float nvScr = smoothstep(0.72, 0.86, nvB) * smoothstep(1.2, 1.35, vNvWp.y) * (1.0 - smoothstep(2.0, 2.4, vNvWp.y));
                diffuseColor.rgb *= (0.86 + 0.26 * nvA) * (1.0 - 0.35 * nvDust) * (1.0 - 0.25 * smoothstep(0.55, 0.8, texture2D(uNvNoise, vec2(nvU * 6.0, vNvWp.y * 0.05)).r));
                diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.32, 0.33, 0.35), nvScr * 0.8);`).replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = clamp(roughnessFactor + 0.2 * (1.0 - smoothstep(0.0, 2.6, vNvWp.y)) - 0.15 * smoothstep(0.72, 0.86, texture2D(uNvNoise, vec2((vNvWp.x + vNvWp.z) * 4.0, vNvWp.y * 0.9)).g), 0.1, 1.0);'); };
        m.customProgramCacheKey = () => 'nvSteelWear'; return m; }
    // placa de identificación de eje (letra-número) en cada columna
    function ejeTex(t) { const k = 'eje' + t; if (NV.tex[k]) return NV.tex[k]; const c = cv(128, 160), g = c.getContext('2d'); g.fillStyle = '#f2c414'; g.fillRect(0, 0, 128, 160); g.fillStyle = '#fbfbf8'; g.fillRect(8, 8, 112, 144);
        g.fillStyle = '#111'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '900 34px Arial Black, Arial'; g.fillText('EJE', 64, 36); g.font = '900 64px Arial Black, Arial'; g.fillText(t, 64, 104);
        g.globalCompositeOperation = 'source-atop'; const r = rng(t.charCodeAt(0) * 31 + t.length); for (let i = 0; i < 40; i++) { g.fillStyle = `rgba(60,50,30,${r() * 0.12})`; g.beginPath(); g.arc(r() * 128, r() * 160, 2 + r() * 10, 0, 7); g.fill(); }
        const tx = mkTex(c, true); tx.wrapS = tx.wrapT = THREE.ClampToEdgeWrapping; NV.tex[k] = tx; return tx; }
    function colMats() { if (NV.mats.col) return NV.mats.col; NV.mats.col = { steel: steelWear(new THREE.MeshStandardMaterial({ color: lin(0x26386e), metalness: 0.45, roughness: 0.5 })), plate: new THREE.MeshStandardMaterial({ color: lin(0x4a4d52), metalness: 0.55, roughness: 0.62 }), grout: new THREE.MeshStandardMaterial({ color: lin(0x8f8c86), roughness: 0.95 }),
            guard: new THREE.MeshStandardMaterial({ map: guardTex(), roughness: 0.48, metalness: 0.0, envMapIntensity: 0.8 }), guardTop: new THREE.MeshStandardMaterial({ color: lin(0xd0a00c), roughness: 0.55 }), bolt: new THREE.MeshStandardMaterial({ color: lin(0x9aa0a8), metalness: 0.8, roughness: 0.35 }) }; return NV.mats.col; }
    // agrega a "grp" una columna en (x, z) de altura h; "alongX" = alas paralelas al eje X (muro frontal/trasero). Todas llevan protector, placa base con grout y 4 anclas con tuerca.
    window.naveColumna = function (grp, x, z, h, alongX, conProtector = true) { const M = colMats(), bw = 0.34, bd = 0.34, tf = 0.022, tw = 0.014;
        const add = (geo, mat, px, py, pz) => { const m = new THREE.Mesh(geo, mat); m.position.set(px, py, pz); m.castShadow = false; m.receiveShadow = true; grp.add(m); return m; };
        if (alongX) { add(new THREE.BoxGeometry(bw, h, tf), M.steel, x, h / 2, z - bd / 2 + tf / 2); add(new THREE.BoxGeometry(bw, h, tf), M.steel, x, h / 2, z + bd / 2 - tf / 2); add(new THREE.BoxGeometry(tw, h, bd - 2 * tf), M.steel, x, h / 2, z); }
        else { add(new THREE.BoxGeometry(tf, h, bw), M.steel, x - bd / 2 + tf / 2, h / 2, z); add(new THREE.BoxGeometry(tf, h, bw), M.steel, x + bd / 2 - tf / 2, h / 2, z); add(new THREE.BoxGeometry(bd - 2 * tf, h, tw), M.steel, x, h / 2, z); }
        add(new THREE.BoxGeometry(0.86, 0.02, 0.86), M.grout, x, 0.01, z); add(new THREE.BoxGeometry(0.76, 0.028, 0.76), M.plate, x, 0.034, z);
        [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([a, b]) => { add(new THREE.CylinderGeometry(0.016, 0.016, 0.11, 6), M.bolt, x + a * 0.31, 0.075, z + b * 0.31); add(new THREE.CylinderGeometry(0.032, 0.032, 0.025, 6), M.bolt, x + a * 0.31, 0.06, z + b * 0.31); });
        if (conProtector) { const gr = guardGeo(); add(gr.body, M.guard, x, 0.04, z).rotation.y = (x * 7.1 + z * 3.3) % 6.28; const top = add(gr.top, M.guardTop, x, 1.24, z); top.rotation.x = -Math.PI / 2;
            add(new THREE.CylinderGeometry(0.5, 0.52, 0.04, 32), M.grout, x, 0.02, z); }
        // atiesadores de la placa base y placa de eje hacia el interior de la nave
        [-1, 1].forEach(sd => add(new THREE.BoxGeometry(alongX ? 0.012 : 0.2, 0.18, alongX ? 0.2 : 0.012), M.steel, x + (alongX ? sd * 0.08 : 0), 0.14, z + (alongX ? 0 : sd * 0.08)));
        try { const n = Math.round((alongX ? x : z) / 10 + 6), L = alongX ? 'A' : (x < 0 ? 'B' : 'C'), pl = new THREE.Mesh(new THREE.PlaneGeometry(0.26, 0.325), new THREE.MeshStandardMaterial({ map: ejeTex(L + '-' + n), roughness: 0.6 }));
            const nx = alongX ? 0 : -Math.sign(x), nz = alongX ? 1 : 0; pl.position.set(x + nx * (bd / 2 + 0.004), 2.9, z + nz * (bd / 2 + 0.004)); pl.lookAt(x + nx * 5, 2.9, z + nz * 5); grp.add(pl); } catch (e) { } };   // protector de polietileno de alta densidad (Ø 0.96 m × 1.2 m) con abolladuras y base de anclaje
    // cuerpo del protector con abolladuras (vértices empujados hacia dentro en 3 golpes) — geometría compartida
    function guardGeo() { if (NV.guardGeo) return NV.guardGeo; const g = new THREE.CylinderGeometry(0.46, 0.48, 1.2, 40, 8, true), p = g.attributes.position, r = rng(4711), hits = [];
        for (let i = 0; i < 3; i++) hits.push([r() * 6.28, -0.45 + r() * 0.6, 0.12 + r() * 0.12, 0.03 + r() * 0.035]);
        for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), a = Math.atan2(z, x), rr = Math.hypot(x, z); let d = 0;
            hits.forEach(([ha, hy, hs, hd]) => { let da = Math.abs(a - ha); da = Math.min(da, 6.283 - da) * rr; const q = Math.hypot(da, y - hy) / hs; if (q < 1) d += hd * (1 - q * q) * (1 - q * q); });
            const k = (rr - d) / rr; p.setXYZ(i, x * k, y, z * k); }
        g.translate(0, 0.6, 0); g.computeVertexNormals(); NV.guardGeo = { body: g, top: new THREE.RingGeometry(0.34, 0.47, 40) }; return NV.guardGeo; }

    // ---------- techo: losacero con relieve, armaduras, largueros, rociadores, charolas y cubierta exterior ----------
    function deckTex(ext) { const k = ext ? 'deckExt' : 'deck'; if (NV.tex[k]) return NV.tex[k]; const S = 256, P = ext ? S / 2 : Math.round(S * 0.3), r = rng(ext ? 71 : 61), A = cv(S, S), N = cv(S, S), ga = A.getContext('2d'), gn = N.getContext('2d'), ia = ga.createImageData(S, S), inn = gn.createImageData(S, S);
        const prof = ribProfile(P);
        for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const p = y % P, hh = ext ? (p < 6 ? 1 : 0) : prof.h[p], ss = ext ? (p < 3 ? 0.6 : p < 6 ? -0.6 : 0) : prof.s[p], k = (y * S + x) * 4, len = Math.hypot(ss, 1), nz = (r() - 0.5) * (ext ? 10 : 8);
            const b = ext ? 178 + nz : (184 + 12 * hh + nz); ia.data[k] = b - 3; ia.data[k + 1] = b; ia.data[k + 2] = b + 4; ia.data[k + 3] = 255;
            inn.data[k] = 128; inn.data[k + 1] = (ss / len * 0.5 + 0.5) * 255; inn.data[k + 2] = (1 / len * 0.5 + 0.5) * 255; inn.data[k + 3] = 255; }
        ga.putImageData(ia, 0, 0); gn.putImageData(inn, 0, 0);
        for (let i = 0; i < 30; i++) { const x = r() * S, y = r() * S, rad = 6 + r() * 30; const gg = ga.createRadialGradient(x, y, 0, x, y, rad); gg.addColorStop(0, `rgba(${ext ? '90,84,70' : '255,255,255'},${ext ? 0.035 : 0.04})`); gg.addColorStop(1, 'rgba(0,0,0,0)'); ga.fillStyle = gg; ga.fillRect(x - rad, y - rad, rad * 2, rad * 2); }   // floreado del galvanizado / mugre exterior
        NV.tex[k] = { map: mkTex(A, true), normal: mkTex(N, false) }; return NV.tex[k]; }

    // perspectiva aérea del techo: la estructura lejana se funde con el aire de la nave (menos contraste → sin moiré ni parpadeo)
    const HAZE = new THREE.Color(0.19, 0.205, 0.235);
    function hazeMat(m, fx, key) { m.onBeforeCompile = sh => { sh.uniforms.uNvHaze = { value: HAZE }; sh.fragmentShader = 'uniform vec3 uNvHaze;\n' + sh.fragmentShader.replace('#include <tonemapping_fragment>', 'gl_FragColor.rgb = mix(gl_FragColor.rgb, uNvHaze, smoothstep(7.0, 62.0, length(vViewPosition)) * 0.58);\n#include <tonemapping_fragment>'); if (fx) fx(sh); }; m.customProgramCacheKey = () => 'nvHaze' + (key || ''); return m; }
    // losacero: oclusión horneada en el sombreador (junto a cada larguero y armadura, en las esquinas con los muros) y rebote de luz alrededor de los domos
    function deckFx(o) { return sh => { sh.uniforms.uNvPO = { value: new THREE.Vector3(-o.W / 2 + 2.5, (o.trussZ || [0])[0], (o.skyZ || [0])[0]) }; sh.uniforms.uNvHalf = { value: new THREE.Vector2(o.W / 2, o.D / 2) };
        sh.vertexShader = 'varying vec3 vNvWp;\n' + sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n vNvWp = (modelMatrix * vec4(transformed, 1.0)).xyz;');
        sh.fragmentShader = 'uniform vec3 uNvPO;\nuniform vec2 uNvHalf;\nvarying vec3 vNvWp;\n' + sh.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
            float nvPx = abs(fract((vNvWp.x - uNvPO.x) / 2.5 + 0.5) - 0.5) * 2.5, nvTz = abs(fract((vNvWp.z - uNvPO.y) / 15.0 + 0.5) - 0.5) * 15.0, nvSk = abs(fract((vNvWp.z - uNvPO.z) / 22.0 + 0.5) - 0.5) * 22.0;
            float nvWall = min(uNvHalf.x - abs(vNvWp.x), uNvHalf.y - abs(vNvWp.z));
            float nvAO = (0.42 + 0.58 * smoothstep(0.03, 0.75, nvPx)) * (0.5 + 0.5 * smoothstep(0.1, 2.6, nvTz)) * (0.45 + 0.55 * smoothstep(0.0, 3.0, nvWall));
            float nvGlow = (1.0 - smoothstep(0.85, 3.8, nvSk)) * step(abs(vNvWp.x), uNvHalf.x - 4.0);
            float nvTs = 1.0 - smoothstep(0.2, 1.6, abs(mod(vNvWp.z - uNvPO.y + 7.5, 15.0) - 7.5 - 0.9)) * 0.45;   // sombra de cada armadura sobre la lámina (luz de los domos ligeramente desplazada)
            float nvMid = 0.62 + 0.38 * smoothstep(0.0, uNvHalf.x * 0.8, nvWall);   // la cubierta se ilumina hacia el centro de la nave (rebote del piso) y cae hacia los muros
            diffuseColor.rgb *= nvAO * (0.5 + 0.6 * nvGlow) * nvTs * nvMid;`).replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += vec3(0.55, 0.6, 0.66) * nvGlow * nvGlow * 0.12;'); }; }
    // franja de policarbonato perimetral: acanalado, polvo asentado abajo, escurrimientos; coordenadas de mundo (sin estiramientos)
    function policTex() { if (NV.tex.polic) return NV.tex.polic; const W = 256, H = 256, c = cv(W, H), g = c.getContext('2d'), r = rng(515);
        const gg0 = g.createLinearGradient(0, 0, 0, H); gg0.addColorStop(0, '#c9d6e2'); gg0.addColorStop(0.5, '#eef4fa'); gg0.addColorStop(1, '#b7c2cb'); g.fillStyle = gg0; g.fillRect(0, 0, W, H);
        for (let x = 0; x < W; x += W / 13) { const gg = g.createLinearGradient(x, 0, x + W / 13, 0); gg.addColorStop(0, 'rgba(70,90,110,.30)'); gg.addColorStop(0.3, 'rgba(255,255,255,.25)'); gg.addColorStop(0.55, 'rgba(255,255,255,0)'); gg.addColorStop(1, 'rgba(60,80,100,.22)'); g.fillStyle = gg; g.fillRect(x, 0, W / 13, H); }
        const gd = g.createLinearGradient(0, H, 0, H * 0.55); gd.addColorStop(0, 'rgba(88,78,60,.75)'); gd.addColorStop(1, 'rgba(88,78,60,0)'); g.fillStyle = gd; g.fillRect(0, 0, W, H);   // polvo y hollín asentados en la parte baja
        for (let i = 0; i < 26; i++) { const x = r() * W, w = 1 + r() * 4, y0 = r() * H * 0.4, gg = g.createLinearGradient(0, y0, 0, H); gg.addColorStop(0, 'rgba(80,72,58,0)'); gg.addColorStop(1, `rgba(80,72,58,${0.15 + r() * 0.3})`); g.fillStyle = gg; g.fillRect(x, y0, w, H - y0); }
        for (let i = 0; i < 40; i++) { const x = r() * W, y = r() * H, rad = 4 + r() * 22, gg = g.createRadialGradient(x, y, 0, x, y, rad); gg.addColorStop(0, `rgba(70,64,52,${0.05 + r() * 0.12})`); gg.addColorStop(1, 'rgba(70,64,52,0)'); g.fillStyle = gg; g.fillRect(x - rad, y - rad, rad * 2, rad * 2); }
        g.fillStyle = 'rgba(40,44,50,.85)'; g.fillRect(0, 0, 3, H);   // traslape / montante
        const t = mkTex(c, true); NV.tex.polic = t; return t; }
    window.navePolicarbonatoMat = function () { if (NV.mats.polic) return NV.mats.polic; const T = policTex(), y0 = (typeof WAREHOUSE !== 'undefined' ? WAREHOUSE.h : 12) - 2.15;
        const m = new THREE.MeshStandardMaterial({ color: lin(0xd6e2ec), map: T, emissive: lin(0xb9d2ea), emissiveMap: T, emissiveIntensity: 0.3, roughness: 0.32, metalness: 0.0, envMapIntensity: 0.6 });
        m.onBeforeCompile = sh => { sh.uniforms.uNvY0 = { value: y0 }; sh.vertexShader = 'uniform float uNvY0;\n' + sh.vertexShader.replace('#include <uv_vertex>', `#include <uv_vertex>
            { vec4 nvWp = modelMatrix * vec4(position, 1.0); vec3 nvWn = normalize(mat3(modelMatrix) * normal); float nvA = abs(nvWn.x) > 0.5 ? nvWp.z : nvWp.x; vUv = vec2(nvA / 1.2, (nvWp.y - uNvY0) / 1.1); }`); };
        m.customProgramCacheKey = () => 'nvPolic'; NV.mats.polic = m; return m; };

    // cubierta exterior: membrana TPO con traslapes, mugre, charcos (rugosidad baja), escurrimientos, andadores y sombras de contacto de los equipos
    function azoteaTex(W, D, o, units) { if (NV.tex.azotea) return NV.tex.azotea; const q = nvQ(), cw = q === 2 ? 1024 : 512, ch = Math.round(cw * (D + 1) / (W + 1)), s = cw / (W + 1), X = x => (x + (W + 1) / 2) * s, Z = z => (z + (D + 1) / 2) * s, r = rng(2718);
        const A = cv(cw, ch), g = A.getContext('2d'), R = cv(cw, ch), gr = R.getContext('2d');
        g.fillStyle = '#a5a8a9'; g.fillRect(0, 0, cw, ch); gr.fillStyle = 'rgb(200,200,200)'; gr.fillRect(0, 0, cw, ch);
        const blob = (G, x, z, rad, rgb, a, sx = 1) => { G.save(); G.translate(X(x), Z(z)); G.scale(sx, 1); const gg = G.createRadialGradient(0, 0, 0, 0, 0, rad * s); gg.addColorStop(0, `rgba(${rgb},${a})`); gg.addColorStop(1, `rgba(${rgb},0)`); G.fillStyle = gg; G.fillRect(-rad * s, -rad * s, 2 * rad * s, 2 * rad * s); G.restore(); };
        for (let i = 0; i < 700; i++) blob(g, (r() - 0.5) * W, (r() - 0.5) * D, 0.6 + r() * 7, r() < 0.75 ? '84,78,66' : '215,217,218', 0.04 + r() * 0.1, 0.5 + r());   // mugre y polvo
        // charcos secos (aureolas) y charcos con agua (rugosidad baja)
        const ponds = []; for (let i = 0; i < 9; i++) ponds.push([(r() - 0.5) * (W - 6), (r() - 0.5) * (D - 6), 1.2 + r() * 3.2]);
        const stain = (G, x, z, rad, rgb, a) => { G.save(); G.translate(X(x), Z(z)); G.fillStyle = `rgba(${rgb},${a})`; G.beginPath(); const n = 22, ph = r() * 6; for (let k = 0; k <= n; k++) { const t = k / n * 6.283, w = rad * s * (0.8 + 0.25 * Math.sin(t * 3 + ph) + 0.12 * Math.sin(t * 7 + ph * 2)); G.lineTo(Math.cos(t) * w * 1.35, Math.sin(t) * w); } G.closePath(); G.fill(); G.restore(); };
        ponds.forEach(([x, z, rad]) => { g.save(); g.filter = 'blur(' + Math.max(1, Math.round(0.12 * s)) + 'px)'; stain(g, x, z, rad * 1.15, '96,86,68', 0.22); stain(g, x, z, rad, '150,140,120', 0.25); stain(g, x, z, rad * 0.62, '62,66,72', 0.35); g.restore();
            gr.save(); gr.filter = 'blur(' + Math.max(1, Math.round(0.1 * s)) + 'px)'; stain(gr, x, z, rad * 0.62, '18,18,18', 1); gr.restore();
            g.fillStyle = '#2a2c30'; g.beginPath(); g.arc(X(x), Z(z), Math.max(2, 0.16 * s), 0, 6.29); g.fill(); g.strokeStyle = '#8c9096'; g.lineWidth = Math.max(1, 0.05 * s); g.stroke(); });   // coladera de azotea
        // traslapes de rollos (3 m) y uniones de cabecera escalonadas
        for (let z = -D / 2 + 3; z < D / 2; z += 3) { g.fillStyle = 'rgba(70,72,74,.28)'; g.fillRect(0, Z(z), cw, Math.max(1, 0.03 * s)); g.fillStyle = 'rgba(255,255,255,.35)'; g.fillRect(0, Z(z) + Math.max(1, 0.03 * s), cw, Math.max(1, 0.05 * s)); const off = r() * 20;
            for (let x = -W / 2 + off; x < W / 2; x += 18 + r() * 8) { g.fillStyle = 'rgba(70,72,74,.25)'; g.fillRect(X(x), Z(z - 3), Math.max(1, 0.03 * s), 3 * s); } }
        // tono por rollo (cada rollo de 3 m sale de un lote distinto) y soldadura de traslape más visible
        for (let z = -D / 2; z < D / 2; z += 3) { const v = r() - 0.5; g.fillStyle = v < 0 ? `rgba(70,66,58,${0.03 + -v * 0.08})` : `rgba(235,236,236,${0.03 + v * 0.07})`; g.fillRect(0, Z(z), cw, 3 * s);
            g.fillStyle = 'rgba(232,234,235,.32)'; g.fillRect(0, Z(z) - 0.12 * s, cw, 0.12 * s); g.fillStyle = 'rgba(40,40,42,.4)'; g.fillRect(0, Z(z) - 0.13 * s, cw, Math.max(1, 0.02 * s)); }
        // parches de reparación (membrana nueva, más blanca, con orilla sellada)
        for (let i = 0; i < 14; i++) { const x = (r() - 0.5) * (W - 6), z = (r() - 0.5) * (D - 6), w = (0.8 + r() * 2.6) * s, d = (0.6 + r() * 1.8) * s, rr = 0.12 * s;
            g.save(); g.translate(X(x), Z(z)); g.rotate((r() - 0.5) * 0.1); g.beginPath(); g.moveTo(rr, 0); g.arcTo(w, 0, w, d, rr); g.arcTo(w, d, 0, d, rr); g.arcTo(0, d, 0, 0, rr); g.arcTo(0, 0, w, 0, rr); g.closePath();
            g.fillStyle = r() < 0.7 ? 'rgba(226,228,229,.55)' : 'rgba(120,118,112,.35)'; g.fill(); g.strokeStyle = 'rgba(48,48,50,.55)'; g.lineWidth = Math.max(1, 0.03 * s); g.stroke(); g.restore(); }
        // rutas de caminado: losetas de protección (gris oscuro, juntas de 5 cm) desde la escotilla hasta cada equipo
        { const hx = -W / 2 + 6, hz = D / 2 - 2; units.forEach(([ux, uz]) => { const pts = [[hx, hz], [hx, uz + (uz > 0 ? 1.9 : -1.9)], [ux, uz + (uz > 0 ? 1.9 : -1.9)]];
            for (let k = 0; k < pts.length - 1; k++) { const [x0, z0] = pts[k], [x1, z1] = pts[k + 1], L = Math.hypot(x1 - x0, z1 - z0); for (let t = 0; t < L; t += 0.95) { const px = x0 + (x1 - x0) * t / L, pz = z0 + (z1 - z0) * t / L;
                g.fillStyle = 'rgba(40,40,42,.35)'; g.fillRect(X(px) - 0.47 * s, Z(pz) - 0.45 * s, 0.94 * s, 0.94 * s); { const v = Math.round(112 + r() * 18); g.fillStyle = `rgb(${v},${v + 2},${v + 3})`; } g.fillRect(X(px) - 0.44 * s, Z(pz) - 0.42 * s, 0.88 * s, 0.88 * s);
                gr.fillStyle = 'rgb(235,235,235)'; gr.fillRect(X(px) - 0.44 * s, Z(pz) - 0.42 * s, 0.88 * s, 0.88 * s); } } }); }
        // sombras de contacto y escurrimientos de óxido / condensado bajo los equipos
        units.forEach(([x, z]) => { g.save(); g.filter = 'blur(' + Math.max(1, Math.round(0.25 * s)) + 'px)'; g.fillStyle = 'rgba(20,20,22,.5)'; g.fillRect(X(x - 1.75), Z(z - 1.2), 3.5 * s, 2.4 * s); g.restore(); blob(g, x, z, 2.6, '30,30,32', 0.16, 1.3);
            for (let k = 0; k < 7; k++) { const sx = x + (r() - 0.5) * 2.6, L = 0.8 + r() * 2.4, gg = g.createLinearGradient(0, Z(z + 0.9), 0, Z(z + 0.9 + L)); gg.addColorStop(0, `rgba(110,70,40,${0.2 + r() * 0.2})`); gg.addColorStop(1, 'rgba(110,70,40,0)'); g.fillStyle = gg; g.fillRect(X(sx), Z(z + 0.9), Math.max(1, (0.05 + r() * 0.12) * s), L * s); } });
        (o.skyZ || []).forEach(z => { g.save(); g.filter = 'blur(' + Math.max(1, Math.round(0.2 * s)) + 'px)'; g.fillStyle = 'rgba(20,20,22,.4)'; g.fillRect(X(-(W - 8) / 2 - 0.4), Z(z - 1.15), (W - 7.2) * s, 2.3 * s); g.restore(); });
        { const e = 1.6 * s; [[0, 0, e, 0, 0, 0, e, ch], [cw, 0, cw - e, 0, cw - e, 0, e, ch], [0, 0, 0, e, 0, 0, cw, e], [0, ch, 0, ch - e, 0, ch - e, cw, e]].forEach(([x0, y0, x1, y1, rx, ry, rw, rh]) => { const gg = g.createLinearGradient(x0, y0, x1, y1); gg.addColorStop(0, 'rgba(60,56,48,.55)'); gg.addColorStop(0.25, 'rgba(60,56,48,.22)'); gg.addColorStop(1, 'rgba(60,56,48,0)'); g.fillStyle = gg; g.fillRect(rx, ry, rw, rh); }); }   // polvo acumulado y sombra al pie del pretil
        { const img = g.getImageData(0, 0, cw, ch), d = img.data; for (let k = 0; k < d.length; k += 4) { const n = (r() - 0.5) * 8; d[k] += n; d[k + 1] += n; d[k + 2] += n; } g.putImageData(img, 0, 0); }
        const tA = mkTex(A, true), tR = mkTex(R, false); tA.wrapS = tA.wrapT = tR.wrapS = tR.wrapT = THREE.ClampToEdgeWrapping; NV.tex.azotea = { map: tA, rough: tR }; return NV.tex.azotea; }
    function pretilTex() { if (NV.tex.pretil) return NV.tex.pretil; const W = 512, H = 64, c = cv(W, H), g = c.getContext('2d'), r = rng(3141); g.fillStyle = '#ffffff'; g.fillRect(0, 0, W, H);
        for (let i = 0; i < 70; i++) { const x = r() * W, w = 1 + r() * 5, L = H * (0.2 + r() * 0.7), gg = g.createLinearGradient(0, 0, 0, L); gg.addColorStop(0, `rgba(70,62,50,${0.1 + r() * 0.2})`); gg.addColorStop(1, 'rgba(70,62,50,0)'); g.fillStyle = gg; g.fillRect(x, 0, w, L); }   // escurrimientos bajo el tapajunta
        const gb = g.createLinearGradient(0, H, 0, H * 0.55); gb.addColorStop(0, 'rgba(60,54,44,.5)'); gb.addColorStop(1, 'rgba(60,54,44,0)'); g.fillStyle = gb; g.fillRect(0, 0, W, H);   // salpicadura y polvo en la base
        const t = mkTex(c, true); t.repeat.set(10, 1); NV.tex.pretil = t; return t; }
    function persianaTex() { if (NV.tex.pers) return NV.tex.pers; const W = 256, H = 128, c = cv(W, H), g = c.getContext('2d'); g.fillStyle = '#b9bdc3'; g.fillRect(0, 0, W, H);
        g.fillStyle = '#9da2a9'; g.fillRect(0, 0, W, 8); g.fillRect(0, H - 8, W, 8); g.fillRect(0, 0, 8, H); g.fillRect(W - 8, 0, 8, H);
        for (let y = 14; y < H - 10; y += 6) { g.fillStyle = '#3a3e45'; g.fillRect(12, y, W - 24, 3); g.fillStyle = '#d8dce0'; g.fillRect(12, y + 3, W - 24, 1); }   // rejilla del condensador
        const gg = g.createLinearGradient(0, H, 0, H * 0.5); gg.addColorStop(0, 'rgba(90,70,45,.35)'); gg.addColorStop(1, 'rgba(90,70,45,0)'); g.fillStyle = gg; g.fillRect(0, 0, W, H);
        const t = mkTex(c, true); NV.tex.pers = t; return t; }
    function ventiTex() { if (NV.tex.venti) return NV.tex.venti; const S = 128, c = cv(S, S), g = c.getContext('2d'); g.fillStyle = '#16181b'; g.fillRect(0, 0, S, S); g.strokeStyle = '#8a9098'; g.lineWidth = 1.6;
        for (let rr = 8; rr < S / 2; rr += 7) { g.beginPath(); g.arc(S / 2, S / 2, rr, 0, 6.29); g.stroke(); } for (let a = 0; a < 6.28; a += 6.28 / 12) { g.beginPath(); g.moveTo(S / 2, S / 2); g.lineTo(S / 2 + Math.cos(a) * S / 2, S / 2 + Math.sin(a) * S / 2); g.stroke(); }
        g.fillStyle = '#4b5058'; g.beginPath(); g.arc(S / 2, S / 2, 10, 0, 6.29); g.fill(); const t = mkTex(c, true); t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; NV.tex.venti = t; return t; }

    function domoTex() { if (NV.tex.domo) return NV.tex.domo; const W = 512, H = 64, c = cv(W, H), g = c.getContext('2d'), r = rng(808); g.fillStyle = '#ffffff'; g.fillRect(0, 0, W, H);
        for (let x = 0; x < W; x += 8) { g.fillStyle = 'rgba(40,60,80,.28)'; g.fillRect(x, 0, 2, H); g.fillStyle = 'rgba(255,255,255,.5)'; g.fillRect(x + 2, 0, 1, H); }   // acanalado del policarbonato
        for (let i = 0; i < 30; i++) { const x = r() * W, w = 10 + r() * 60; g.fillStyle = `rgba(90,80,60,${0.06 + r() * 0.12})`; g.fillRect(x, 0, w, H); }   // polvo
        const t = mkTex(c, true); t.repeat.set(12, 1); NV.tex.domo = t; return t; }
    window.naveTechoAAA = function (roof, o) { try { const q = nvQ(), W = o.W, D = o.D, h = o.h, hw = W / 2, hd = D / 2, T = deckTex(false);
            const mt = roof.material; T.map.repeat.set(W / 1, D / 1); T.normal.repeat.set(W / 1, D / 1);
            roof.material = hazeMat(new THREE.MeshStandardMaterial({ map: T.map, normalMap: T.normal, normalScale: new THREE.Vector2(0.5, 0.5), roughness: 0.55, metalness: 0.3, side: THREE.FrontSide }), deckFx(o), 'deck'); if (mt && mt.dispose) mt.dispose();
            const rs = new THREE.Group(), C = h2 => lin(h2), add = (geo, mat, x, y, z, rx, rz, ry) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); if (rx) m.rotation.x = rx; if (rz) m.rotation.z = rz; if (ry) m.rotation.y = ry; rs.add(m); return m; };
            // paleta sobria: acero estructural gris de un solo color, galvanizado y rociadores rojo óxido apagado
            const truss = hazeMat(new THREE.MeshStandardMaterial({ color: C(0x3c424b), metalness: 0.4, roughness: 0.58 })), galv = hazeMat(new THREE.MeshStandardMaterial({ color: C(0xa9afb6), metalness: 0.55, roughness: 0.45 })),
                red = hazeMat(new THREE.MeshStandardMaterial({ color: C(0x8c1d1d), metalness: 0.2, roughness: 0.55 })), brass = hazeMat(new THREE.MeshStandardMaterial({ color: C(0xb8964a), metalness: 0.8, roughness: 0.35 }));
            // armaduras principales (Warren) cada 15 m: cuerda superior, cuerda inferior y diagonales
            (o.trussZ || []).forEach(z => { const yt = h - 0.29, yb = h - 1.55; add(new THREE.BoxGeometry(W, 0.12, 0.16), truss, 0, yt, z); add(new THREE.BoxGeometry(W - 0.6, 0.1, 0.14), truss, 0, yb, z);
                const step = 1.25, dy = yt - yb; for (let x = -hw + 0.3, k = 0; x < hw - 0.3 - step; x += step, k++) { const len = Math.hypot(step, dy), ang = Math.atan2(step, dy) * (k % 2 ? 1 : -1); add(new THREE.BoxGeometry(0.06, len, 0.06), truss, x + step / 2, (yt + yb) / 2, z, 0, ang); } });
            // largueros (polín Z galvanizado) a lo largo de Z cada 1.5 m
            const purl = hazeMat(new THREE.MeshStandardMaterial({ color: C(0xa3a9b0), metalness: 0.55, roughness: 0.42 })); for (let x = -hw + 2.5; x < hw - 0.5; x += 2.5) add(new THREE.BoxGeometry(0.06, 0.2, D - 0.6), purl, x, h - 0.11, 0);
            // red de rociadores contra incendio: un cabezal y ramales cada 12 m con colgantes
            const pr = q ? 8 : 6; add(new THREE.CylinderGeometry(0.08, 0.08, W - 1, pr * 2), red, 0, h - 0.5, -hd + 2.2, 0, Math.PI / 2);
            for (let x = -hw + 6; x < hw - 1; x += 12) { add(new THREE.CylinderGeometry(0.05, 0.05, D - 3, pr * 2), red, x, h - 0.5, 0.5, Math.PI / 2);
                for (let z = -hd + 3; z < hd - 1.5; z += 3) { add(new THREE.BoxGeometry(0.012, 0.42, 0.012), galv, x, h - 0.27, z + 1.5); if (q) { add(new THREE.CylinderGeometry(0.012, 0.016, 0.08, 6), brass, x, h - 0.58, z); add(new THREE.CylinderGeometry(0.032, 0.032, 0.006, 8), brass, x, h - 0.625, z); } } }
            // charolas portacables sobre cada línea de luminarias
            (o.trayX || []).forEach(x => { add(new THREE.BoxGeometry(0.32, 0.012, D - 4), galv, x, h - 0.36, 0); [-1, 1].forEach(sd => add(new THREE.BoxGeometry(0.012, 0.07, D - 4), galv, x + sd * 0.16, h - 0.33, 0)); for (let z = -hd + 4; z < hd - 3; z += 3) add(new THREE.BoxGeometry(0.01, 0.34, 0.01), galv, x, h - 0.18, z); });
            // remate perimetral: viga de borde, canalón interior galvanizado, largueros de fachada (girts) que enmarcan la franja de policarbonato y montantes cada 1.2 m
            { const ft = 0.25, edge = [[0, -hd, W, 1, 0], [0, hd, W, -1, 0], [-hw, 0, D, 1, 1], [hw, 0, D, -1, 1]];
              edge.forEach(([x0, z0, L, sg, ax]) => { const P = (off, y, w, hh, d, mat) => { const gx = ax ? x0 + sg * (ft + off) : 0, gz = ax ? 0 : z0 + sg * (ft + off); add(ax ? new THREE.BoxGeometry(d, hh, L - 0.6) : new THREE.BoxGeometry(L - 0.6, hh, d), mat, ax ? gx : x0, y, ax ? z0 : gz); };
                  P(0.16, h - 0.42, 0, 0.42, 0.3, truss); P(0.2, h - 0.12, 0, 0.18, 0.38, galv); P(0.06, h - 0.98, 0, 0.16, 0.1, purl); P(0.06, h - 2.22, 0, 0.16, 0.1, purl);
                  if (q) for (let t = -L / 2 + 1.2; t < L / 2 - 0.6; t += 1.2) { const gx = ax ? x0 + sg * (ft + 0.035) : t, gz = ax ? t : z0 + sg * (ft + 0.035); add(new THREE.BoxGeometry(ax ? 0.05 : 0.045, 1.12, ax ? 0.045 : 0.05), purl, gx, h - 1.6, gz); } }); }
            // cubierta exterior (sólo visible desde arriba)
            { const units = [[-15, -20], [12, -5], [-6, 18], [18, 30]], E = azoteaTex(W, D, o, units), noise = noiseTex();
              const topM = new THREE.MeshStandardMaterial({ map: E.map, roughnessMap: E.rough, roughness: 1, metalness: 0.0, envMapIntensity: 0.9 });
              topM.onBeforeCompile = sh => { sh.uniforms.uNvNoise = { value: noise }; sh.uniforms.uNvSz = { value: new THREE.Vector2(W + 1, D + 1) }; sh.fragmentShader = 'uniform sampler2D uNvNoise;\nuniform vec2 uNvSz;\n' + sh.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\n diffuseColor.rgb *= (0.86 + 0.28 * texture2D(uNvNoise, vUv * uNvSz / 7.0).r) * (0.8 + 0.3 * texture2D(uNvNoise, vUv * uNvSz / 41.0 + 0.3).g) * (0.94 + 0.12 * texture2D(uNvNoise, vUv * uNvSz / 1.3).b);'); }; topM.customProgramCacheKey = () => 'nvAzotea';
              add(new THREE.PlaneGeometry(W + 1, D + 1), topM, 0, h + 0.06, 0, -Math.PI / 2);
              // pretil con espesor real: muro de 0.9 m, cara interior más oscura y tapajunta galvanizado con vuelo
              const par = new THREE.MeshStandardMaterial({ color: C(0xa29f97), map: pretilTex(), roughness: 0.85, metalness: 0.0 }), cap = new THREE.MeshStandardMaterial({ color: C(0xb7bcc2), roughness: 0.4, metalness: 0.6 }), PH = 0.9, PT = 0.3;
              [[0, -hd - 0.35, W + 1.3, PT], [0, hd + 0.35, W + 1.3, PT], [-hw - 0.35, 0, PT, D + 0.4], [hw + 0.35, 0, PT, D + 0.4]].forEach(([x, z, w, d]) => { add(new THREE.BoxGeometry(w, PH, d), par, x, h + PH / 2, z); add(new THREE.BoxGeometry(w + (w > d ? 0.1 : 0.14), 0.06, d + (w > d ? 0.14 : 0.1)), cap, x, h + PH + 0.03, z); });
              // domos corridos: guarnición de lámina + policarbonato acanalado
              const curb = new THREE.MeshStandardMaterial({ color: C(0x7d838a), roughness: 0.55, metalness: 0.5 }), dome = new THREE.MeshStandardMaterial({ color: C(0x8fa6b8), map: domoTex(), roughness: 0.32, metalness: 0.0, emissive: C(0x0e1822), emissiveIntensity: 0.5, envMapIntensity: 0.8, transparent: true, opacity: 0.88 });
              (o.skyZ || []).forEach(z => { [-1, 1].forEach(sd => add(new THREE.BoxGeometry(W - 7.7, 0.3, 0.12), curb, 0, h + 0.15, z + sd * 0.86)); [-1, 1].forEach(sd => add(new THREE.BoxGeometry(0.12, 0.3, 1.84), curb, sd * (W - 7.8) / 2, h + 0.15, z));
                  add(new THREE.CylinderGeometry(1.33, 1.33, W - 7.9, 18, 1, false, Math.PI / 2 - 0.7, 1.4), dome, 0, h + 0.3 - 1.33 * Math.cos(0.7), z, 0, Math.PI / 2); });
              // equipos de aire acondicionado (paquete): base, gabinete con rejillas, ventiladores con guarda, ductos al techo, desconectador y tubería
              const hvac = new THREE.MeshStandardMaterial({ color: C(0xc6cacf), roughness: 0.5, metalness: 0.45 }), louv = new THREE.MeshStandardMaterial({ map: persianaTex(), roughness: 0.55, metalness: 0.4 }), dark = new THREE.MeshStandardMaterial({ color: C(0x2a2d33), roughness: 0.7, metalness: 0.3 }),
                    vent = new THREE.MeshStandardMaterial({ map: ventiTex(), roughness: 0.6, metalness: 0.3 }), ductM = new THREE.MeshStandardMaterial({ color: C(0x9fa5ac), roughness: 0.45, metalness: 0.6 }), elec = new THREE.MeshStandardMaterial({ color: C(0x8a8f96), roughness: 0.5, metalness: 0.4 }), cond = new THREE.MeshStandardMaterial({ color: C(0x3b3f45), roughness: 0.6, metalness: 0.2 });
              const curbM = new THREE.MeshStandardMaterial({ color: C(0x8e949b), roughness: 0.5, metalness: 0.55 }), flashM = new THREE.MeshStandardMaterial({ color: C(0x9c9fa1), roughness: 0.9, metalness: 0.0 }), paverM = new THREE.MeshStandardMaterial({ color: C(0x7b7e80), roughness: 0.95, metalness: 0.0 });
              units.forEach(([x, z]) => { const y0 = h + 0.06; add(new THREE.BoxGeometry(3.5, 0.07, 2.4), flashM, x, y0 + 0.035, z); add(new THREE.BoxGeometry(3.2, 0.4, 2.05), curbM, x, y0 + 0.2, z); add(new THREE.BoxGeometry(3.0, 0.08, 1.9), dark, x, y0 + 0.44, z);   // guarnición sólida de lámina con su chaflán de membrana
                  for (let a = -2.0; a <= 2.01; a += 0.8) add(new THREE.BoxGeometry(0.72, 0.05, 0.72), paverM, x + a, y0 + 0.025, z + (z > 0 ? 1.75 : -1.75));   // andador de losetas de concreto (geometría real, apoyada)
                  const body = new THREE.Mesh(new THREE.BoxGeometry(2.8, 1.25, 1.7), [louv, louv, hvac, hvac, louv, louv]); body.position.set(x, y0 + 0.48 + 0.625, z); rs.add(body);
                  [-0.7, 0.7].forEach(dx => { add(new THREE.CylinderGeometry(0.52, 0.52, 0.16, 24, 1, true), hvac, x + dx, y0 + 1.81, z); const gd = add(new THREE.CircleGeometry(0.5, 24), vent, x + dx, y0 + 1.88, z, -Math.PI / 2); gd.rotation.z = r2(); add(new THREE.TorusGeometry(0.52, 0.025, 6, 24), ductM, x + dx, y0 + 1.89, z, Math.PI / 2); });
                  [-0.55, 0.55].forEach(dx => { const sz = z > 0 ? -1 : 1; add(new THREE.BoxGeometry(0.62, 0.5, 0.5), ductM, x + dx, y0 + 0.9, z + sz * 1.08); add(new THREE.BoxGeometry(0.62, 0.95, 0.55), ductM, x + dx, y0 + 0.56, z + sz * 1.45); add(new THREE.BoxGeometry(0.82, 0.22, 0.75), curbM, x + dx, y0 + 0.11, z + sz * 1.45); add(new THREE.BoxGeometry(0.98, 0.05, 0.92), flashM, x + dx, y0 + 0.025, z + sz * 1.45); });   // ductos de inyección y retorno: codo y bajada a la nave con su guarnición
                  add(new THREE.BoxGeometry(0.3, 0.42, 0.16), elec, x + 1.65, y0 + 0.88, z + 0.6); add(new THREE.CylinderGeometry(0.025, 0.025, 0.7, 6), cond, x + 1.65, y0 + 0.35, z + 0.6);   // desconectador y tubo conduit
                  add(new THREE.CylinderGeometry(0.03, 0.03, 1.9, 6), cond, x - 1.55, y0 + 0.09, z, Math.PI / 2);   // línea de condensado
                  // líneas de refrigerante y conduit sobre soportes de hule hacia el pretil
                  const run = 6 + (x < 0 ? 4 : 2), dirX = x < 0 ? -1 : 1; for (let t = 0.3; t < run; t += 1.5) add(new THREE.BoxGeometry(0.22, 0.12, 0.42), dark, x + dirX * (1.75 + t), y0 + 0.06, z + 0.4);
                  [[0.28, 0.045, ductM], [0.4, 0.03, cond], [0.52, 0.02, cond]].forEach(([dz, rad, mm]) => { const pp = add(new THREE.CylinderGeometry(rad, rad, run, 8), mm, x + dirX * (1.75 + run / 2), y0 + 0.15 + rad, z + dz); pp.rotation.z = Math.PI / 2; });
                  [-1, 1].forEach(sd => add(new THREE.BoxGeometry(3.3, 0.05, 0.1), dark, x, y0 + 0.5, z + sd * 0.72)); });   // rieles de apoyo del gabinete
              // escotilla de acceso y respiraderos
              add(new THREE.BoxGeometry(1.0, 0.35, 1.0), curb, -hw + 6, h + 0.23, hd - 2); add(new THREE.BoxGeometry(0.92, 0.04, 0.92), hvac, -hw + 6, h + 0.42, hd - 2);
              for (let i = 0; i < 6; i++) { const vx = -hw + 8 + i * 9, vz = (i % 2 ? -1 : 1) * 12; add(new THREE.CylinderGeometry(0.06, 0.06, 0.5, 8), cond, vx, h + 0.3, vz); add(new THREE.CylinderGeometry(0.11, 0.08, 0.08, 8), cond, vx, h + 0.58, vz); } }
            if (typeof mergeStaticMeshes === 'function') mergeStaticMeshes(rs); rs.traverse(m => { if (m.isMesh) { m.castShadow = false; m.receiveShadow = false; } });
            roof.updateMatrix(); rs.applyMatrix4(roof.matrix.clone().invert()); rs.name = 'roofStruct'; roof.add(rs); return true; } catch (e) { console.warn('[SIM] techo PBR:', e.message); return false; } };
    let r2s = 9; const r2 = () => { r2s = (r2s * 16807) % 2147483647; return (r2s / 2147483647) * 6.28; };
})();
