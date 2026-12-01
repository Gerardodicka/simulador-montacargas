/* DICKA · #166 «Tu mejor puntaje» al terminar un recorrido 3D (usa el historial que ya vive solo en este dispositivo) */
window.dkMejor = function (juego, nombre, score, max) {
  try {
    score = Number(score); if (!isFinite(score)) return;   // sin puntaje válido no se muestra nada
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
