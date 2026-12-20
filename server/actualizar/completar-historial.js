// Completa ganadores y niveles menores de premio vacíos en todo el histórico (nunca pisa datos; para corregir
// valores distintos a los oficiales está corregir.js). Las fuentes oficiales no muestran todo el histórico.
// Uso: node server/actualizar/completar-historial.js [carpeta de datos]   (por defecto ./data)
import { completarHistorial } from './index.js';

const dir = process.argv[2] || 'data';
for (const juego of ['quini6', 'lotoplus', 'telekino']) {
  const t = Date.now();
  try {
    const r = await completarHistorial(dir, juego);
    console.log(`${juego}: ${r.completados.length} sorteos completados (${Math.round((Date.now() - t) / 1000)} s)`);
    for (const a of r.avisos) console.log(`  aviso: ${a}`);
  } catch (e) { console.log(`${juego}: error, el archivo quedó como estaba (${e.message})`); }
}
