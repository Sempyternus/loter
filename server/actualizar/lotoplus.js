// Loto Plus: fuente oficial, Lotería de la Ciudad. La página de resultados carga un JS con los datos en JSON
// (números de las 4 modalidades y el Plus; por nivel: ganadores, pozo y premio por ganador).
// Montos: pozo = parte entera; premio por ganador = redondeado al peso (igual que el histórico).
import { descargar, numeros } from './comun.js';

const CIUDAD = 'https://loto.loteriadelaciudad.gob.ar';
const MODS = { tradicional: 'Tradicional', match: 'Match', desquite: 'Desquite', sale_o_sale: 'Sale o Sale' };
const SIN_DATO = { trad_ganadores_6: '?', match_ganadores_6: '?', desq_ganadores_6: '?' };

const entero = v => (Number.isFinite(+v) && v !== '' && v != null ? String(Math.trunc(+v)) : '');
// Premio por ganador: redondeado al peso; 0 o ausente = sin dato (un nivel con ganadores no paga $0).
const redondo = v => (Number.isFinite(+v) && +v > 0 ? String(Math.round(+v)) : '');
// "VACANTE" → '0'; 12 → '12'; otra cosa → null.
const gan = g => { const s = String(g ?? '').trim(); return /^vacante$/i.test(s) ? '0' : /^\d+$/.test(s) ? String(+s) : null; };

// Saca `window.NOMBRE = [...]` del JS de la página.
function dato(js, nombre) {
  const m = js.match(new RegExp(`window\\.${nombre} = (\\[[\\s\\S]*?\\]);\\s*(?:window\\.|$)`));
  if (!m) return null;
  try { return JSON.parse(m[1]); } catch { return null; }
}

// Ganadores y premios de un sorteo (PREMIOS_DATA), o null si todavía no están publicados.
function premios(p) {
  if (!p?.juegos?.length) return null;
  const niveles = n => p.juegos.find(j => j.juego === n)?.niveles ?? [];
  const nivel = (n, k) => niveles(n).find(x => x.aciertos === k);
  const o = {};
  for (const [n, pre] of [['Tradicional', 'trad'], ['Match', 'match'], ['Desquite', 'desq']]) {
    const x = nivel(n, 6), g = x && gan(x.ganadores);
    if (g == null) return null; // sin el premio mayor no se toma nada: queda pendiente
    o[`${pre}_ganadores_6`] = g;
    o[`${pre}_pozo_6`] = entero(x.pozo);
  }
  for (const [n, pre] of [['Tradicional', 'trad'], ['Match', 'match']]) {
    for (const k of [5, 4]) {
      const x = nivel(n, k), g = x ? gan(x.ganadores) : null;
      o[`${pre}_ganadores_${k}`] = g ?? '';
      o[`${pre}_premio_${k}`] = g && g !== '0' ? redondo(x.premio_unid) : '';
    }
  }
  // Sale o Sale paga al mayor nivel con ganadores y nunca queda vacante: si no hay ganadores, los datos
  // todavía no son definitivos (por ejemplo, ceros de relleno) y no se toma nada.
  const sos = niveles('Sale o Sale').filter(x => +gan(x.ganadores) > 0).sort((a, b) => b.aciertos - a.aciertos)[0];
  if (!sos) return null;
  o.sos_aciertos = String(sos.aciertos);
  o.sos_ganadores = gan(sos.ganadores);
  o.sos_premio = redondo(sos.premio_unid);
  return o;
}

// JS de resultados-data.php → fila completa (con '?' si faltan los ganadores), o null si el sorteo no está.
export function parsear(js, sorteo) {
  const res = dato(js, 'RESULTADOS_DATA'), pre = dato(js, 'PREMIOS_DATA');
  if (!res || !pre) throw new Error('formato inesperado en la página de la Lotería de la Ciudad');
  const r = res.find(x => x.sorteo === sorteo);
  if (!r) return null;
  const f = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(r.fecha ?? '');
  const nj = r.numeros_juegos ?? {};
  const fila = { sorteo, fecha: f && `${f[1]}-${f[2]}-${f[3]}` };
  for (const [c, n] of Object.entries(MODS)) fila[c] = numeros((nj[n] ?? []).join(' '), 6, 0, 45);
  const plus = String(nj['Número Plus']?.[0] ?? '');
  fila.numero_plus = /^\d$/.test(plus) ? plus.padStart(2, '0') : null;
  if (!fila.fecha || !fila.numero_plus || Object.keys(MODS).some(c => !fila[c])) throw new Error(`formato de números inesperado en el sorteo ${sorteo}`);
  // Los premios se usan solo si vienen con los mismos números (control de coherencia de la propia fuente).
  const p = pre.find(x => x.sorteo === sorteo);
  const mismos = p && Object.entries(MODS).every(([c, n]) => numeros((p.numeros_juegos?.[n] ?? []).join(' '), 6, 0, 45) === fila[c]);
  return { ...fila, ...((mismos && premios(p)) || SIN_DATO) };
}

const urlSorteo = n => `${CIUDAD}/includes/resultados-data.php?sorteo=${n}`;

// Fila oficial del sorteo n, o null si todavía no está.
export async function oficial(n) {
  return parsear(await descargar(urlSorteo(n)) ?? '', n);
}

// Reintenta los ganadores de un sorteo ya cargado (solo si la fuente trae los mismos números).
export async function ganadores(fila) {
  const nueva = await oficial(Number(fila.sorteo));
  const iguales = nueva && ['numero_plus', ...Object.keys(MODS)].every(c => nueva[c] === fila[c]);
  return iguales && nueva.trad_ganadores_6 !== '?' ? nueva : null;
}

// Sorteos posteriores a `ultimo`, del más viejo al más nuevo. Si la fuente no responde, lanza error.
export async function nuevos(ultimo) {
  const portada = await descargar(`${CIUDAD}/`);
  const max = Number(portada?.match(/resultados-data\.php\?sorteo=(\d+)/)?.[1]);
  if (!max) throw new Error('la página de la Lotería de la Ciudad no muestra el último sorteo (¿cambió el formato?)');
  const avisos = [], filas = [];
  for (let n = ultimo + 1; n <= Math.min(max, ultimo + 10); n++) {
    let fila;
    try {
      fila = parsear(await descargar(urlSorteo(n)) ?? '', n);
      if (!fila) throw new Error('la portada lo anuncia pero sus datos todavía no están');
    } catch (e) {
      if (!filas.length) throw new Error(`Sorteo ${n}: ${e.message}`);
      avisos.push(`Sorteo ${n}: ${e.message}`); break; // se guardan los anteriores
    }
    filas.push(fila);
  }
  return { filas, avisos };
}
