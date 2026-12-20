// Completa ganadores y niveles menores de premio en todo el histórico (descarga una nota por sorteo).
// Uso: node server/actualizar/completar-historial.js [carpeta de datos]   (por defecto ./data)
import { completarHistorial } from './index.js';

const dir = process.argv[2] || 'data';
for (const juego of ['quini6', 'lotoplus', 'telekino']) {
  const t = Date.now();
  try {
    const r = await completarHistorial(dir, juego);
    console.log(`${juego}: ${r.completados.length} sorteos completados (${Math.round((Date.now() - t) / 1000)} s)`);
  } catch (e) { console.log(`${juego}: error, el archivo quedó como estaba (${e.message})`); }
}
