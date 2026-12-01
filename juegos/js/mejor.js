/* DICKA · #166 «Tu mejor puntaje» al terminar un recorrido 3D (usa el historial que ya vive solo en este dispositivo) */
window.dkMejor = function (juego, nombre, score, max) {
  try {
    score = Number(score); if (!isFinite(score)) return;   // sin puntaje válido no se muestra nada
    try { dkOirUI(score, max); } catch (e) { }
    const L = JSON.parse(localStorage.getItem('dicka_console_results') || '[]').filter(r => r && r.juego === juego && r.nombre === nombre);
    const prev = L.map(r => parseInt(String(r.score), 10)).filter(n => !isNaN(n));
    const box = document.getElementById('estats'); if (!box) return;
    let d = document.getElementById('mejorFin'); if (!d) { d = document.createElement('div'); d.id = 'mejorFin'; box.appendChild(d); }
    if (!prev.length) { d.dataset.best = ''; d.innerHTML = '<span>🏅 Tu mejor puntaje</span><b>Primer intento: ' + score + '/' + max + '</b>'; return; }
    const best = Math.max.apply(null, prev), rec = score > best; d.dataset.best = best;
    d.innerHTML = '<span>🏅 Tu mejor puntaje</span><b>' + (rec ? '🎉 ¡Nuevo récord! ' + best + ' → ' + score : best + '/' + max + (score === best ? ' · lo igualaste' : ' · hoy ' + score)) + '</b>';
    if (rec) { d.style.background = '#e8f5e9'; d.style.borderRadius = '8px'; }
  } catch (e) { }
};

/* #171 «🔊 Escuchar mi resultado»: lee en voz el resultado de la pantalla final (para quien lee poco) */
window.dkOirUI = function (score, max) {
  const badge = document.getElementById('ebadge'); if (!badge || document.getElementById('oirFin')) return;
  const b = document.createElement('button'); b.id = 'oirFin'; b.type = 'button'; b.textContent = '🔊 Escuchar mi resultado';
  b.style.cssText = 'display:block;margin:10px auto 4px;border:2px solid #2138D3;background:#fff;color:#2138D3;font:800 17px Poppins,Arial,sans-serif;border-radius:12px;padding:10px 18px;min-height:44px;cursor:pointer';
  b.onclick = function () {
    const t = id => { const e = document.getElementById(id); return e ? e.textContent.replace(/\s+/g, ' ').trim() : ''; };
    const mejor = document.querySelector('#mejorFin b'), rev = document.getElementById('review');
    const partes = [t('etitle'), 'Tu puntaje es ' + t('escore') + ' de ' + max + '.', t('ebadge').replace(/[✓✗]/g, '') + '.'];
    if (mejor) partes.push('Tu mejor puntaje: ' + mejor.textContent.replace(/🎉/g, '').replace(/→/g, 'a').replace(/·/g, ',').trim() + '.');
    if (rev && !rev.classList.contains('hidden')) { const l = rev.innerText.split('\n').map(x => x.replace(/^•\s*/, '').trim()).filter(Boolean).slice(0, 3); if (l.length) partes.push(l.join('. ') + '.'); }
    const txt = partes.filter(x => x && x !== '.').join(' '); window.OIR_TXT = txt;
    try { const ss = window.speechSynthesis; if (!ss) return; ss.cancel(); const u = new SpeechSynthesisUtterance(txt); u.lang = 'es-MX'; const v = (ss.getVoices ? ss.getVoices() : []).filter(x => /^es/i.test(x.lang)).sort((a, c) => (/natural|online|neural/i.test(c.name) ? 1 : 0) - (/natural|online|neural/i.test(a.name) ? 1 : 0))[0]; if (v) u.voice = v; ss.speak(u); } catch (e) { }
  };
  badge.after(b);
};
