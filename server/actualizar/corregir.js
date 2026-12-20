// Corrige el histórico con la fuente oficial ("ante cualquier diferencia, vale el extracto oficial").
// Uso: node server/actualizar/corregir.js [carpeta de datos] [--aplicar]
//   Sin --aplicar solo informa las diferencias. Con --aplicar guarda antes una copia que no se rota
//   (data/respaldo/antes-de-oficiales-<juego>.csv) y escribe los valores oficiales.
// Si en un sorteo los números o la fecha no coinciden con la fuente oficial, la fila no se toca: se avisa.
// Las fuentes oficiales solo muestran parte del histórico (Santa Fe: 3 meses; Telekino: 7 sorteos).
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { copyFile, mkdir, stat } from 'node:fs/promises';
import { leerCsv, escribirCsv, conCandado, LECTORES, NUMEROS } from './index.js';

export function corregirHistorial(dirData, juego, { aplicar = false, lector = LECTORES[juego] } = {}) {
  return conCandado(dirData, async () => {
    const ruta = join(dirData, juego + '.csv');
    const { cols, filas } = await leerCsv(ruta);
    const clave = ['fecha', ...NUMEROS[juego].flatMap(([c]) => c)];
    const cache = new Map(), cambios = [], distintos = [], errores = [];
    let revisados = 0;
    for (const f of filas) {
      let o;
      try { o = await lector.oficial(Number(f.sorteo), cache); } catch (e) { errores.push(`${f.sorteo}: ${e.message}`); continue; }
      if (!o) continue; // fuera de lo que muestra la fuente oficial
      revisados++;
      const otros = clave.filter(c => o[c] !== f[c]);
      if (otros.length) { distintos.push(`${f.sorteo}: ${otros.map(c => `${c} histórico "${f[c]}" / oficial "${o[c]}"`).join('; ')}`); continue; }
      // Solo se escriben valores oficiales con dato (un '?' o vacío oficial no borra lo que ya hay).
      for (const c of cols) {
        if (!(c in o) || clave.includes(c) || c === 'sorteo') continue;
        const v = String(o[c]);
        // Excepción: un premio vacío oficial en un nivel que la fuente da como vacante sí borra el monto viejo.
        const vacante = /_premio/.test(c) && o[c.replace('_premio', '_ganadores')] === '0';
        if ((v === '' && !vacante) || v === '?' || v === f[c]) continue;
        cambios.push({ sorteo: f.sorteo, col: c, antes: f[c], despues: v });
        if (aplicar) f[c] = v;
      }
    }
    if (aplicar && cambios.length) {
      await mkdir(join(dirData, 'respaldo'), { recursive: true });
      const copia = join(dirData, 'respaldo', `antes-de-oficiales-${juego}.csv`);
      if (!(await stat(copia).catch(() => null))) await copyFile(ruta, copia);
      await escribirCsv(dirData, juego, cols, filas);
    }
    return { juego, revisados, cambios, distintos, errores };
  });
}

// Uso por comando.
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const dir = process.argv.slice(2).find(a => !a.startsWith('--')) || 'data';
  const aplicar = process.argv.includes('--aplicar');
  for (const juego of Object.keys(LECTORES)) {
    try {
      const r = await corregirHistorial(dir, juego, { aplicar });
      console.log(`\n== ${juego}: ${r.revisados} sorteos comparados con la fuente oficial, ${r.cambios.length} valores ${aplicar ? 'corregidos' : 'distintos'}`);
      for (const c of r.cambios) console.log(`  ${c.sorteo} ${c.col}: "${c.antes}" → "${c.despues}"`);
      for (const d of r.distintos) console.log(`  NO SE TOCÓ (números o fecha distintos) ${d}`);
      for (const e of r.errores) console.log(`  error ${e}`);
    } catch (e) { console.log(`\n== ${juego}: ERROR ${e.message}`); }
  }
}
