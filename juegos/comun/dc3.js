// DICKA · Constancia DC-3 a partir de la plantilla oficial (juegos/comun/dc3-base.docx). Se arma en el navegador con JSZip:
// los datos no salen del equipo. Marcadores de la plantilla: {{NOMBRE}} {{PUESTO}} {{CURSO}} {{DURACION}} {{AGENTE}},
// ¤ = 18 casillas de la CURP y • = 16 casillas de fechas (inicio: año 4, mes 2, día 2; fin: igual).
// Uso: const blob = await generarDC3({ nombre, curp, puesto, curso, duracion, inicio:'YYYY-MM-DD', fin:'YYYY-MM-DD', agente });
(function () {
  const esc = s => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const digitos = iso => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || '')); return m ? (m[1] + m[2] + m[3]).split('') : null; };
  async function generarDC3(d) {
    if (typeof JSZip === 'undefined') throw new Error('No se cargó JSZip (librería para armar el DC-3)');
    const r = await fetch('/juegos/comun/dc3-base.docx', { cache: 'force-cache' });
    if (!r.ok) throw new Error('No se pudo leer la plantilla DC-3');
    const zip = await JSZip.loadAsync(await r.arrayBuffer());
    let xml = await zip.file('word/document.xml').async('string');
    // Casillas de la CURP (18), en orden de documento
    const curp = String(d.curp || '').toUpperCase().padEnd(18, ' ').split('');
    let i = 0; xml = xml.replace(/¤/g, () => esc(curp[i++] || ' '));
    // Casillas de fechas (16): inicio y luego fin
    const fechas = [...(digitos(d.inicio) || Array(8).fill(' ')), ...(digitos(d.fin) || Array(8).fill(' '))];
    let j = 0; xml = xml.replace(/•/g, () => esc(fechas[j++] || ' '));
    // Campos de texto
    const campos = { NOMBRE: d.nombre, PUESTO: d.puesto, CURSO: d.curso, DURACION: d.duracion, AGENTE: d.agente };
    xml = xml.replace(/\{\{([A-Z]+)\}\}/g, (_, k) => esc(campos[k] == null ? '' : campos[k]));
    zip.file('word/document.xml', xml);
    return zip.generateAsync({ type: 'blob', mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' });
  }
  window.generarDC3 = generarDC3;
})();
