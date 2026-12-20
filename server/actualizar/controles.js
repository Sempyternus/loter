// Controles de la tarea automática: detectan datos atrasados aunque ninguna fuente haya dado error
// (por ejemplo, una página que dejó de actualizarse). Lógica pura, sin internet.
import { JUEGOS } from '../../public/js/reglas.js';
import { pendiente } from './index.js';

const ART = -3; // hora de Argentina (UTC-3, sin horario de verano)
const MARGEN_H = 34; // horas desde la medianoche del día del sorteo: 10:00 del día siguiente (hora argentina)

// 'dd-mm-yyyy' o 'dd/mm/yyyy' → instante de la medianoche argentina de ese día (ms).
const medianoche = f => { const [d, m, y] = f.split(/[-/]/).map(Number); return Date.UTC(y, m - 1, d) - ART * 3600e3; };

// Devuelve una lista de problemas (vacía si todo está al día). `filas`: del CSV, la más nueva primero.
export function revisarAtraso(juego, filas, ahora = Date.now()) {
  const problemas = [];
  const ult = filas[0];
  if (!ult) return [`${juego}: el archivo no tiene sorteos`];
  // Próximo día de sorteo después del último guardado.
  const dias = JUEGOS[juego].dias;
  let t = medianoche(ult.fecha);
  if (!Number.isFinite(t) || !/^\d{2}[-/]\d{2}[-/]\d{4}$/.test(ult.fecha)) return [`${juego}: fecha ilegible en el último sorteo guardado (${ult.sorteo}: "${ult.fecha}")`];
  do t += 864e5; while (!dias.includes(new Date(t + ART * 3600e3).getUTCDay()));
  if (ahora > t + MARGEN_H * 3600e3) {
    const f = new Date(t + ART * 3600e3);
    problemas.push(`${juego}: falta el sorteo del ${String(f.getUTCDate()).padStart(2, '0')}/${String(f.getUTCMonth() + 1).padStart(2, '0')} (el último guardado es el ${ult.sorteo} del ${ult.fecha})`);
  }
  for (const f of filas.slice(0, 6)) {
    if (pendiente(juego, f) && ahora > medianoche(f.fecha) + MARGEN_H * 3600e3) problemas.push(`${juego}: el sorteo ${f.sorteo} (${f.fecha}) sigue sin ganadores`);
  }
  return problemas;
}
