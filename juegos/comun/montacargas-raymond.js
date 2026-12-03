/* Montacargas Raymond del simulador (mismo modelo que juegos/simulador-montacarga.html).
   Lo usa la escena de la cámara del Dojo. Requiere almacen-comun.js (rayMats, raymondTex, raymondReachDetail, makeTextTexture, mergeStaticMeshes). */
const FORK_SPECS = {
    reach:      { code: '7500', name: 'Reach-Fork', type: 'Reach', ico: '🏗️', w: 1.15, len: 2.6, maxSpeed: 11, maxMast: 9.0, reachStages: 1, reachM: 0.65, stand: true, outriggers: true, forkZ: 2.4, cap: '1,600 kg', desc: ['Operador de pie, postura lateral', 'Brazos de apoyo (outriggers) al frente', 'Pantógrafo de una etapa · 0.65 m', 'Ideal para pasillos angostos'], tag: 'PASILLO 2.7 m' },
    doublereach:{ code: '7700', name: 'Reach-Fork Double Deep', type: 'Double Reach', ico: '🏗️', w: 1.2, len: 2.8, maxSpeed: 11, maxMast: 10.0, reachStages: 2, reachM: 1.3, stand: true, outriggers: true, forkZ: 2.5, cap: '1,600 kg', desc: ['Pantógrafo de dos etapas · 1.3 m', 'Alcanza la segunda tarima del rack', 'Mástil hasta 10 m', 'Requiere máxima precisión'], tag: 'DOBLE PROFUNDIDAD' },
    counter:    { code: '4750', name: 'Contrabalanceo eléctrico', type: 'Contrabalanceo', ico: '🚜', w: 1.25, len: 3.3, maxSpeed: 16, maxMast: 6.0, reachStages: 0, reachM: 0, stand: false, outriggers: false, forkZ: 2.0, cap: '2,500 kg', desc: ['Operador sentado, 4 ruedas · con horquillas', 'Contrapeso trasero, sin brazos de apoyo', 'Horquillas directas al mástil (inclinación)', 'Más rápido · radio de giro amplio'], tag: 'ANDENES Y PATIO · TARIMAS' },
    orderpicker:{ code: '5600', name: 'Orderpicker', type: 'Orderpicker', ico: '🧗', w: 1.0, len: 2.9, maxSpeed: 9, maxMast: 9.5, reachStages: 0, reachM: 0, stand: true, outriggers: true, forkZ: 2.6, cap: '1,360 kg', platform: true, desc: ['La plataforma del operador sube con las horquillas', 'Surtido pieza a pieza en altura', 'Arnés obligatorio', 'Velocidad limitada en altura'], tag: 'SURTIDO EN ALTURA' },
    clamp:      { code: '4250-CC', name: 'Carton Clamp', type: 'Carton Clamp', ico: '🧲', w: 1.3, len: 3.4, maxSpeed: 13, maxMast: 10.5, reachStages: 0, reachM: 0, stand: false, outriggers: false, forkZ: 1.9, cap: '1,600 kg', clamp: true, desc: ['Equipo dedicado a línea blanca: placas en lugar de horquillas', 'Abrir / cerrar placas · palanca e indicador de presión', 'Presión gobernada o ajustable (según configuración)', 'Registra presión insuficiente/excesiva, carga descentrada y liberación insegura', 'Refrigeradores Whirlpool en STAGING para practicar'], tag: 'LÍNEA BLANCA · SIN TARIMA' },
    pallet:     { code: '8250', name: 'Patín eléctrico', type: 'Pallet Truck', ico: '🛒', w: 0.9, len: 2.4, maxSpeed: 10, maxMast: 0.2, reachStages: 0, reachM: 0, stand: true, outriggers: false, forkZ: 1.6, cap: '2,700 kg', tiller: true, desc: ['Operador de pie con timón', 'Solo eleva 20 cm para transportar', 'Horquillas largas (2 tarimas)', 'Ideal para andenes y surtido'], tag: 'PISO Y ANDENES' }
};
let currentModel = 'doublereach';
function buildPlayerOperator() {}      // el operador de la escena no se monta aquí
function buildCabinJoystick() {}       // el joystick de cabina solo es del simulador
function LOGO_DATA_SRC() { return typeof LOGO_DATA !== 'undefined' ? LOGO_DATA : ''; }
function buildRaymondForklift(scene, forkPosition, forkRotation) {
    let forklift = null;
    forklift = new THREE.Group();
    forklift.position.set(forkPosition.x, forkPosition.y, forkPosition.z);
    forklift.rotation.y = forkRotation.y;
    const sp = spec(), W = sp.w;
    const red = rayMats().paint;
    const dark = rayMats().charcoal;
    const steel = new THREE.MeshStandardMaterial({ color: 0x9a9a9a, metalness: 0.85, roughness: 0.3 });
    const black = new THREE.MeshStandardMaterial({ color: 0x0d0d0d, metalness: 0.9, roughness: 0.4 });
    const grey = new THREE.MeshStandardMaterial({ color: 0x555555, roughness: 0.8 });
    const wheelMat = new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.9 });
    const yellow = new THREE.MeshStandardMaterial({ color: 0xf5c400 });
    const add = (geo, mat, x, y, z, name) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; if (name) m.name = name; forklift.add(m); return m; };
    const wheel = (r, t, x, y, z, role) => { const grp = new THREE.Group(); grp.position.set(x, y, z); grp.name = role || 'wheel'; grp.userData.r = r;
        const tire = new THREE.Mesh(new THREE.CylinderGeometry(r, r, t, 24), new THREE.MeshStandardMaterial({ color: 0x151515, roughness: 0.95 })); tire.rotation.z = Math.PI / 2; tire.castShadow = true; grp.add(tire);
        const hub = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.5, r * 0.5, t + 0.02, 16), steel); hub.rotation.z = Math.PI / 2; grp.add(hub);
        for (let i = 0; i < 5; i++) { const bolt = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.06, r * 0.06, t + 0.04, 8), dark); bolt.rotation.z = Math.PI / 2; bolt.position.set(0, Math.sin(i / 5 * Math.PI * 2) * r * 0.28, Math.cos(i / 5 * Math.PI * 2) * r * 0.28); grp.add(bolt); }
        forklift.add(grp); return grp; };
    const logo = (w, x, y, z, ry) => { const l = new THREE.Mesh(new THREE.PlaneGeometry(w, w * 0.22), new THREE.MeshBasicMaterial({ map: raymondTex(512, 112), transparent: false })); l.position.set(x, y, z); l.rotation.y = ry; forklift.add(l); };
    const dicka = (w, x, y, z, ry) => { const t = new THREE.TextureLoader().load(LOGO_DATA_SRC()); t.anisotropy = 4; const l = new THREE.Mesh(new THREE.PlaneGeometry(w, w * 70 / 242), new THREE.MeshBasicMaterial({ map: t, transparent: true })); l.position.set(x, y, z); l.rotation.y = ry; forklift.add(l); };
    const mastRails = (h, z, gap) => { [-gap, gap].forEach(dx => { add(new THREE.BoxGeometry(0.09, h, 0.16), steel, dx, h / 2, z, 'mastRail'); add(new THREE.BoxGeometry(0.06, h - 0.2, 0.06), dark, dx * 0.6, h / 2, z - 0.1, 'mastRail'); }); add(new THREE.BoxGeometry(gap * 2 + 0.09, 0.08, 0.16), steel, 0, h - 0.04, z); add(new THREE.BoxGeometry(gap * 2 + 0.09, 0.08, 0.16), steel, 0, 0.3, z); };
    const forks = (z, len) => { [-0.3, 0.3].forEach(dx => { add(new THREE.BoxGeometry(0.1, 0.045, len), black, dx, 0.12, z + len / 2 - 0.2, 'fork'); add(new THREE.BoxGeometry(0.1, 0.5, 0.05), black, dx, 0.35, z - 0.2, 'fork'); }); };
    const beacon = (x, y, z) => { const m = add(new THREE.CylinderGeometry(0.07, 0.09, 0.14, 12), new THREE.MeshStandardMaterial({ color: 0x1f6bff, emissive: 0x2a6bff, emissiveIntensity: 0.15, transparent: true, opacity: .92 }), x, y, z); add(new THREE.CylinderGeometry(0.095, 0.095, 0.03, 12), new THREE.MeshStandardMaterial({ color: 0x151515 }), x, y - 0.085, z); window.PLAYER_BEACON = m; };   // torreta: gira/destella con la llave puesta
    const blue = new THREE.SpotLight(0x3366ff, 1.2, 8, 0.4, 0.6); blue.position.set(0, 2.2, -sp.len / 2); blue.target.position.set(0, 0, -5); forklift.add(blue); forklift.add(blue.target);

    if (sp.type === 'Reach' || sp.type === 'Double Reach') {
        // Cuerpo motriz atrás (batería + módulo de tracción)
        add(new THREE.BoxGeometry(W, 1.0, 1.5), red, 0, 0.6, -1.3);
        add(new THREE.BoxGeometry(W - 0.1, 0.35, 1.4), dark, 0, 1.25, -1.3);   // tapa batería
        // Compartimento del operador (postura lateral) con techo protector
        add(new THREE.BoxGeometry(W, 0.12, 0.9), red, 0, 0.15, -0.3);               // piso
        add(new THREE.BoxGeometry(0.08, 1.2, 0.9), red, -W / 2 + 0.04, 0.75, -0.3);  // lateral izq
        add(new THREE.BoxGeometry(W, 1.3, 0.1), red, 0, 0.8, -0.8);                  // respaldo
        [[-1, -0.75], [1, -0.75], [-1, 0.15], [1, 0.15]].forEach(([sx, sz]) => add(new THREE.BoxGeometry(0.06, 2.2, 0.06), steel, sx * (W / 2 - 0.04), 1.25, sz));
        add(new THREE.BoxGeometry(W + 0.05, 0.05, 1.1), steel, 0, 2.35, -0.3);      // techo
        for (let i = -2; i <= 2; i++) add(new THREE.BoxGeometry(0.03, 0.02, 1.1), steel, i * W / 6, 2.33, -0.3);
        add(new THREE.BoxGeometry(0.5, 0.06, 0.25), dark, W / 2 - 0.35, 1.05, 0.05); // consola de control
        add(new THREE.CylinderGeometry(0.03, 0.03, 0.2, 8), dark, W / 2 - 0.25, 1.15, 0.05);
        // Brazos de apoyo (outriggers) con ruedas de carga
        [-1, 1].forEach(sd => { add(new THREE.BoxGeometry(0.18, 0.28, 1.9), red, sd * (W / 2 - 0.09), 0.2, 0.95); wheel(0.14, 0.1, sd * (W / 2 - 0.09), 0.14, 1.75, 'wheelRoll'); });
        wheel(0.3, 0.22, 0.25, 0.3, -1.6, 'wheelSteer'); wheel(0.14, 0.1, -0.4, 0.14, -1.6, 'wheelSteer');      // motriz + caster
        // Mástil + pantógrafo + carro + horquillas
        mastRails(3.6, 0.55, 0.42);
        const carriage = add(new THREE.BoxGeometry(0.95, 0.6, 0.06), dark, 0, 0.5, 0.75, 'carriage');
        add(new THREE.BoxGeometry(0.7, 0.07, 0.6), steel, 0, 0.35, 1.05, 'reach1'); add(new THREE.BoxGeometry(0.07, 0.07, 0.6), steel, -0.33, 0.35, 1.05, 'reach1'); add(new THREE.BoxGeometry(0.07, 0.07, 0.6), steel, 0.33, 0.35, 1.05, 'reach1');
        if (sp.reachStages === 2) { add(new THREE.BoxGeometry(0.62, 0.07, 0.6), steel, 0, 0.3, 1.5, 'reach2'); }
        add(new THREE.BoxGeometry(0.9, 0.9, 0.05), black, 0, 0.55, sp.forkZ - 0.25, 'fork'); // respaldo de carga
        forks(sp.forkZ, 1.15);
        logo(0.9, 0, 0.65, -2.09, Math.PI); logo(0.8, -W / 2 - 0.04, 0.6, -1.3, -Math.PI / 2); logo(0.8, W / 2 + 0.04, 0.6, -1.3, Math.PI / 2);
        dicka(0.5, 0, 1.6, -0.86, Math.PI); beacon(0, 2.45, -0.6); raymondReachDetail(forklift, W, 3.6);
    }
    else if (sp.type === 'Contrabalanceo' || sp.clamp) {
        add(new THREE.BoxGeometry(W, 0.6, 2.6), red, 0, 0.55, -0.9);              // chasis
        add(new THREE.BoxGeometry(W, 0.9, 0.7), dark, 0, 0.75, -2.0);             // contrapeso
        add(new THREE.BoxGeometry(W - 0.25, 0.2, 0.35), dark, 0, 0.95, -0.3);       // tablero bajo frente al operador (deja espacio a las piernas)
        { const cowl = add(new THREE.BoxGeometry(W - 0.35, 0.3, 0.05), dark, 0, 1.08, -0.45); cowl.rotation.x = -0.45; }   // panel inclinado de instrumentos (como el clamp real)
        add(new THREE.BoxGeometry(W - 0.15, 0.22, 0.75), red, 0, 0.94, -1.45);       // tapa de batería bajo el asiento
        { const rub = new THREE.MeshStandardMaterial({ color: 0x1b1b1b, roughness: .95 }); add(new THREE.BoxGeometry(W - 0.22, 0.025, 0.8), rub, 0, 0.862, -0.68);   // piso de hule de la cabina
          for (let i = 0; i < 9; i++) add(new THREE.BoxGeometry(W - 0.3, 0.008, 0.025), rub, 0, 0.878, -1.02 + i * 0.085);   // estrías antiderrapantes
          [-1, 1].forEach(sd => { add(new THREE.BoxGeometry(0.06, 0.32, 0.85), red, sd * (W / 2 - 0.03), 1.02, -0.68);   // costados de la cabina (piernas protegidas)
  });
          const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.18, 0.1), new THREE.MeshBasicMaterial({ map: makeTextTexture([{ text: '0.0 km/h', size: 60, color: '#8ff0b0' }, { text: 'BATERÍA 86%', size: 34, color: '#9fb0ff' }], { w: 256, h: 140, bg: '#04121f' }) })); scr.position.set(0.18, 1.2, -0.43); scr.rotation.set(-0.45, Math.PI, 0); scr.rotation.y = 0; scr.rotateX(0); forklift.add(scr);   // pantalla del tablero
          const grab = add(new THREE.CylinderGeometry(0.018, 0.018, 0.45, 10), dark, -(W / 2 - 0.05), 1.55, -0.1); grab.rotation.x = 0.1; }   // asidero en el poste delantero
        { const seatM = new THREE.MeshStandardMaterial({ color: 0x2b2e34, roughness: .8 }), baseM = new THREE.MeshStandardMaterial({ color: 0x111111, roughness: .6, metalness: .4 });
          add(new THREE.BoxGeometry(0.42, 0.12, 0.38), baseM, 0, 1.1, -1.38);                                   // base de suspensión
          { const cu = add(new THREE.BoxGeometry(0.54, 0.16, 0.5), seatM, 0, 1.23, -1.38); cu.rotation.x = -0.1; }                                    // cojín
          const back = add(new THREE.BoxGeometry(0.52, 0.66, 0.12), seatM, 0, 1.6, -1.64); back.rotation.x = -0.12; const head = add(new THREE.BoxGeometry(0.32, 0.17, 0.1), seatM, 0, 2.02, -1.7); head.rotation.x = -0.12;   // respaldo alto y cabecera
          [-1, 1].forEach(sd => { add(new THREE.BoxGeometry(0.07, 0.06, 0.32), seatM, sd * 0.34, 1.5, -1.44); add(new THREE.BoxGeometry(0.04, 0.2, 0.04), baseM, sd * 0.34, 1.38, -1.56); });   // descansabrazos
}   // asiento de suspensión negro con respaldo alto y apoyacabezas
        const wheelS = add(new THREE.TorusGeometry(0.18, 0.022, 8, 28), dark, 0, 1.6, -0.97); wheelS.rotation.x = 0.81; wheelS.name = 'steerWheel'; // volante perpendicular a la columna, a la altura de las manos del operador sentado
        { const top = new THREE.Vector3(0, 1.6, -0.97), bot = new THREE.Vector3(0, 1.17, -0.55), dir = top.clone().sub(bot).normalize(); const hub = add(new THREE.CylinderGeometry(0.05, 0.05, 0.05, 14), dark, top.x, top.y, top.z); hub.name = 'steerPart'; hub.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
          [0, 2.1, 4.2].forEach(a => { const sp = add(new THREE.BoxGeometry(0.17, 0.014, 0.022), dark, top.x, top.y, top.z); sp.rotation.x = 0.81; sp.rotateZ(a); sp.translateX(0.085); sp.name = 'steerPart'; });
          const col = add(new THREE.CylinderGeometry(0.035, 0.05, top.distanceTo(bot), 10), dark, (top.x + bot.x) / 2, (top.y + bot.y) / 2, (top.z + bot.z) / 2); col.name = 'steerPart'; col.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir); }   // maza, rayos y columna de dirección
        [[-1, -1.7], [1, -1.7], [-1, -0.1], [1, -0.1]].forEach(([sx, sz]) => add(new THREE.BoxGeometry(0.06, 1.5, 0.06), steel, sx * (W / 2 - 0.05), 1.6, sz));
        add(new THREE.BoxGeometry(W + 0.05, 0.05, 1.8), steel, 0, 2.35, -0.9);
        for (let i = -3; i <= 3; i++) add(new THREE.BoxGeometry(0.03, 0.02, 1.8), steel, i * W / 8, 2.33, -0.9);
        wheel(0.36, 0.26, -W / 2 + 0.1, 0.36, 0.1, 'wheelRoll'); wheel(0.36, 0.26, W / 2 - 0.1, 0.36, 0.1, 'wheelRoll'); wheel(0.3, 0.22, -W / 2 + 0.15, 0.3, -1.7, 'wheelSteer'); wheel(0.3, 0.22, W / 2 - 0.15, 0.3, -1.7, 'wheelSteer');
        mastRails(2.6, 0.55, 0.45);
        add(new THREE.BoxGeometry(1.0, 0.7, 0.06), dark, 0, 0.55, 0.75, 'carriage');
        if (sp.clamp) { // Carton clamp: bastidor + dos placas de contacto con brazos hidráulicos
            const PAD_M = new THREE.MeshStandardMaterial({ color: 0xe9ebee, roughness: .55, metalness: .25 });   // placas blancas como el clamp real
            const padT = (() => { const c = document.createElement('canvas'); c.width = 512; c.height = 420; const g = c.getContext('2d'); g.fillStyle = '#e9ebee'; g.fillRect(0, 0, 512, 420); g.fillStyle = '#4a4d52';   // ventanas de aligeramiento
                const poly = p => { g.beginPath(); p.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.closePath(); g.fill(); }; poly([[60, 90], [190, 90], [190, 150], [60, 150]]); poly([[60, 270], [190, 270], [190, 330], [60, 330]]); poly([[90, 210], [250, 170], [410, 210], [250, 250]]);
                g.strokeStyle = '#b9bdc3'; g.lineWidth = 6; g.strokeRect(8, 8, 496, 404); const t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding; return t; })();
            PAD_M.map = padT;
            add(new THREE.BoxGeometry(1.7, 0.9, 0.12), new THREE.MeshStandardMaterial({ color: 0x3a3a3a, metalness: .5, roughness: .45 }), 0, 0.8, 0.85, 'fork');
            add(new THREE.BoxGeometry(W, 0.12, 0.72), new THREE.MeshStandardMaterial({ color: 0xf5c400 }), 0, 1.22, -2.0);   // franja amarilla de identificación en el contrapeso
            const ccT = makeTextTexture([{ text: 'CARTON CLAMP', size: 70, color: '#011131' }], { w: 512, h: 128, bg: '#f5c400' }); const ccP = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.22), new THREE.MeshBasicMaterial({ map: ccT })); ccP.position.set(0, 1.0, -2.36); ccP.rotation.y = Math.PI; forklift.add(ccP);
            [-1, 1].forEach(sd => { [0.55, 1.15].forEach(ay => { const ar = add(new THREE.BoxGeometry(1, 0.11, 0.14), steel, sd * 0.575, ay, 1.02, 'clampArm' + (sd < 0 ? 'L' : 'R')); ar.scale.x = 1.15; });   // brazos laterales del bastidor a cada placa (se estiran al abrir)
                const pad = add(new THREE.BoxGeometry(0.05, 1.25, 1.5), PAD_M, sd * 1.15, 0.75, 1.7, 'clampPad' + (sd < 0 ? 'L' : 'R'));
        });
            add(new THREE.CylinderGeometry(0.06, 0.06, 1.3, 10), steel, 0, 1.1, 0.95, 'fork').rotation.z = Math.PI / 2;   // cilindro hidráulico transversal
} else { add(new THREE.BoxGeometry(0.95, 1.0, 0.04), black, 0, 0.9, 0.8, 'fork'); forks(1.0, 1.15); }
        [-1, 1].forEach(sd => { const cy = add(new THREE.CylinderGeometry(0.045, 0.045, 0.62, 10), steel, sd * 0.42, 0.78, 0.38); cy.rotation.x = Math.PI / 2 - 0.12; }); // cilindros de inclinación: bajos, casi horizontales entre chasis y mástil (no estorban la vista)
        logo(0.9, 0, 0.75, -2.36, Math.PI); logo(0.9, -W / 2 - 0.01, 0.55, -0.9, -Math.PI / 2); logo(0.9, W / 2 + 0.01, 0.55, -0.9, Math.PI / 2);
        dicka(0.5, 0, 1.3, -2.36, Math.PI); beacon(0, 2.45, -1.5);
    }
    else if (sp.type === 'Orderpicker') {
        add(new THREE.BoxGeometry(W, 0.9, 1.3), red, 0, 0.55, -1.2); add(new THREE.BoxGeometry(W - 0.1, 0.3, 1.2), dark, 0, 1.15, -1.2);
        [-1, 1].forEach(sd => { add(new THREE.BoxGeometry(0.16, 0.26, 2.2), red, sd * (W / 2 - 0.08), 0.18, 0.7, ); wheel(0.13, 0.1, sd * (W / 2 - 0.08), 0.13, 1.6, 'wheelRoll'); });
        wheel(0.3, 0.22, 0.2, 0.3, -1.5, 'wheelSteer'); wheel(0.13, 0.1, -0.35, 0.13, -1.5, 'wheelSteer');
        mastRails(3.8, -0.45, 0.45);
        // Plataforma del operador que sube con el mástil
        add(new THREE.BoxGeometry(W - 0.1, 0.08, 1.0), red, 0, 0.35, 0.25, 'platform');
        add(new THREE.BoxGeometry(W - 0.1, 1.1, 0.06), red, 0, 0.9, -0.25, 'platform'); [-1, 1].forEach(sd => add(new THREE.BoxGeometry(0.05, 1.1, 1.0), yellow, sd * (W / 2 - 0.07), 0.9, 0.25, 'platform'));
        add(new THREE.BoxGeometry(W - 0.1, 0.05, 1.0), steel, 0, 2.3, 0.25, 'platform'); [[-1, -0.2], [1, -0.2], [-1, 0.7], [1, 0.7]].forEach(([sx, sz]) => add(new THREE.BoxGeometry(0.05, 1.9, 0.05), steel, sx * (W / 2 - 0.07), 1.4, sz, 'platform'));
        add(new THREE.BoxGeometry(0.4, 0.06, 0.2), dark, 0, 1.0, 0.7, 'platform');
        add(new THREE.BoxGeometry(0.9, 0.8, 0.05), black, 0, 0.5, 0.8, 'carriage');
        forks(1.2, 1.2);
        logo(0.8, 0, 0.8, -1.86, Math.PI); logo(0.7, -W / 2 - 0.01, 0.55, -1.2, -Math.PI / 2); logo(0.7, W / 2 + 0.01, 0.55, -1.2, Math.PI / 2);
        beacon(0, 2.4, -1.0);
    }
    else if (sp.type === 'Pallet Truck') {   // Raymond 8250 (end rider): horquillas → respaldo de carga → cuerpo motriz con batería → plataforma del operador atrás, con respaldo y guardas
        add(new THREE.BoxGeometry(W, 0.85, 0.8), red, 0, 0.55, -0.75); add(new THREE.BoxGeometry(W - 0.06, 0.08, 0.76), dark, 0, 1.01, -0.75);   // cuerpo motriz y tapa
        add(new THREE.BoxGeometry(W - 0.1, 0.3, 0.06), dark, 0, 0.75, -1.16);   // panel trasero del cuerpo (frente al operador)
        add(new THREE.BoxGeometry(W - 0.04, 0.08, 0.58), dark, 0, 0.16, -1.47);   // plataforma antiderrapante
        add(new THREE.BoxGeometry(W - 0.04, 0.03, 0.05), new THREE.MeshStandardMaterial({ color: 0xf2c200 }), 0, 0.215, -1.2);   // orilla amarilla de la plataforma
        add(new THREE.BoxGeometry(W, 1.05, 0.08), red, 0, 0.72, -1.78); add(new THREE.BoxGeometry(W - 0.2, 0.45, 0.06), dark, 0, 0.95, -1.73);   // respaldo envolvente con cojín
        add(new THREE.BoxGeometry(0.07, 1.05, 0.6), red, -W / 2 + 0.035, 0.72, -1.48);   // guarda lateral (la entrada queda del lado derecho)
        [[-W / 2 + 0.03, -1.2], [W / 2 - 0.03, -1.75]].forEach(([x, z]) => add(new THREE.CylinderGeometry(0.02, 0.02, 1.1, 10), dark, x, 0.75, z));   // postes de sujeción
        add(new THREE.CylinderGeometry(0.02, 0.02, 0.56, 10), dark, W / 2 - 0.03, 1.28, -1.47).rotation.x = Math.PI / 2;   // pasamanos superior lado de entrada
        wheel(0.13, 0.12, 0, 0.13, -0.75, 'wheelSteer'); [-0.3, 0.3].forEach(dx => wheel(0.06, 0.08, dx * 1.3, 0.06, -1.6, 'wheelCast')); [-1, 1].forEach(sd => wheel(0.09, 0.08, sd * 0.3, 0.09, 1.9, 'wheelRoll'));
        add(new THREE.BoxGeometry(0.9, 0.95, 0.06), dark, 0, 0.6, -0.32, 'carriage');   // respaldo de carga
        [-0.3, 0.3].forEach(dx => add(new THREE.BoxGeometry(0.17, 0.07, 2.3), black, dx, 0.09, 0.9, 'fork'));
        logo(0.6, -W / 2 - 0.01, 0.55, -0.75, -Math.PI / 2); logo(0.6, W / 2 + 0.01, 0.55, -0.75, Math.PI / 2); logo(0.6, 0, 1.2, -1.83, Math.PI);
    }
    // Joystick de cabina (control multifunción): se inclina con la entrada del operador; la mano derecha del avatar procedural lo toma
    // Placa de identificación DICKA y número de unidad
    const plateT = makeTextTexture([{ text: 'UNIDAD MC-' + (Object.keys(FORK_SPECS).indexOf(currentModel) + 1).toString().padStart(2, '0'), size: 60, color: '#fff' }], { w: 512, h: 128, bg: '#011131' });
    const plate = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 0.15), new THREE.MeshBasicMaterial({ map: plateT })); plate.position.set(0, 1.4, -sp.len / 2 - 0.5); plate.rotation.y = Math.PI; forklift.add(plate);
    forklift.userData.base = null; forklift.userData.wheels = null;
    // Horquillas y carro en un grupo propio ("lift") para que puedan elevarse con la carga
    const lift = new THREE.Group(); lift.name = 'lift';
    forklift.children.slice().forEach(c => { if (c.name === 'fork' || c.name === 'carriage') lift.add(c); });
    forklift.add(lift); forklift.userData.lift = lift;
    mergeStaticMeshes(forklift); forklift.traverse(o => { if (o.isMesh) o.castShadow = o.geometry.attributes.position.count > 200; });
    scene.add(forklift);
    return forklift;
}
