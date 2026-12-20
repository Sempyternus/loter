// Telekino y Rekino: números de quini-6-resultados.com.ar; ganadores de las notas de diariouno.com.ar
// (solo si los números de la nota coinciden).
import { descargar, aTexto, numeros, monto, cantidad, mesesSitemap, urlsEnSitemaps, seccion, renglon, ganadoresEn, montoEn, montoCu } from './comun.js';

const BASE = 'https://www.quini-6-resultados.com.ar/telekino/resultados.aspx?sorteo=';
const UNO = 'https://www.diariouno.com.ar';

// "01 02 ..." o "010206..." (30 dígitos) → '01 02 ...'
const quince = s => {
  const d = s.replace(/\s/g, '');
  return numeros(d.length === 30 ? d.match(/\d\d/g).join(' ') : s, 15, 1, 25);
};

// Texto de quini-6-resultados → fila con números, o null si el sorteo no salió.
export function parsearNumeros(texto, sorteo) {
  const x = texto.match(new RegExp(`Sorteo ${sorteo} del (\\d{2}/\\d{2}/\\d{4}) TELEKINO ([\\d ]+?) REKINO ([\\d ]+)`, 'i'));
  if (!x) return null;
  const fila = { sorteo, fecha: x[1], telekino: quince(x[2]), rekino: quince(x[3]) };
  if (!fila.telekino || !fila.rekino) throw new Error('formato de números inesperado');
  return fila;
}

// Texto de una nota de diariouno → ganadores, o null si sus números no coinciden con `fila`.
export function parsearNota(texto, fila) {
  // Redacción libre: "01 - 02 - ... 15 aciertos VACANTE", "24- 15- 14 ... 1 y 16", "1 GANADOR, ganó $X",
  // "17 GANADORES, cada uno gana $X". Se busca cada sorteo por sus números y se lee lo que sigue.
  const tk = seccion(texto, 'Telekino', 15, fila.telekino, /REKINO/i);
  // El Rekino se lee solo pegado a sus números y antes de cualquier otra nota ("Leé también", etc.).
  const rk = seccion(texto, 'REKINO', 15, fila.rekino, /Premios con|cart[óo]n ganador|Le[ée] tambi[ée]n|Telekino sorteo \d|sorteo \d{4}/i);
  // Renglón de 15 aciertos, sin pasar al de 14 (ahí hay montos de otro nivel).
  const r15 = tk && renglon(tk, 15);
  const g = ganadoresEn(r15);
  const r = rk?.slice(0, 120).match(/(?<![\d.])([\d.]+) ganad\w*[^$]{0,40}\$ ?([\d.,]+)/i);
  if (!g || !r) return null;
  const menores = {};
  for (const k of [14, 13, 12]) {
    const rk = renglon(tk, k), gk = ganadoresEn(rk);
    menores[`telekino_ganadores_${k}`] = gk ?? '';
    menores[`telekino_premio_${k}`] = gk && gk !== '0' ? montoCu(rk) : '';
  }
  return {
    ...menores,
    telekino_ganadores_15: g, telekino_premio_15: g === '0' ? '' : montoEn(r15),
    rekino_ganadores: cantidad(r[1]), rekino_premio_cu: monto(r[2]),
  };
}

const SIN_DATO = { telekino_ganadores_15: '?' };

export async function ganadores(fila, cache = new Map()) {
  const [, m, y] = fila.fecha.split('/');
  const urls = await urlsEnSitemaps(UNO, mesesSitemap(y, m), new RegExp(`/[^/]*telekino[^/]*-sorteo-${fila.sorteo}-`), cache);
  for (const u of urls) {
    const html = await descargar(u).catch(() => null);
    const g = html && parsearNota(aTexto(html), fila);
    if (g) return g;
  }
  return null;
}

export async function nuevos(ultimo) {
  const avisos = [], filas = [], cache = new Map();
  for (let n = ultimo + 1; n <= ultimo + 10; n++) {
    let fila;
    try {
      const html = await descargar(BASE + n);
      fila = html && parsearNumeros(aTexto(html), n);
    } catch (e) { avisos.push(`Sorteo ${n}: ${e.message}`); break; } // se guardan los anteriores
    if (!fila) break;
    const g = await ganadores(fila, cache).catch(() => null);
    if (!g) avisos.push(`Sorteo ${n}: ganadores sin confirmar (diariouno sin nota o con números distintos)`);
    filas.push({ ...fila, ...(g || SIN_DATO) });
  }
  return { filas, avisos };
}
