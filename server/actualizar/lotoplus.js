// Loto Plus: números de quini-6-resultados.com.ar; ganadores de las notas de c5n.com
// (solo si los números de la nota coinciden: c5n tiene notas repetidas o equivocadas).
import { descargar, aTexto, numeros, fechaTexto, mesesSitemap, urlsEnSitemaps, seccion, renglon, ganadoresEn, montoEn } from './comun.js';

const BASE = 'https://www.quini-6-resultados.com.ar/loto/lotoresultados.aspx?sorteo=';
const C5N = 'https://www.c5n.com';
const MODS = ['tradicional', 'match', 'desquite', 'sale_o_sale'];

// HTML de quini-6-resultados → fila con números (sin ganadores), o null si el sorteo no salió.
export function parsearNumeros(html, sorteo) {
  const p = [...html.matchAll(/<p class="lblNumero">([^<]*)<\/p>/g)].map(m => m[1]);
  if (!p.length) return null;
  const lead = html.match(/<p class="lead">([\s\S]*?)<\/p>/);
  const nro = lead && Number(aTexto(lead[1]).match(/sorteo n[úu]mero (\d+)/i)?.[1]);
  if (nro && nro < sorteo) return null; // el sitio muestra el último sorteo: el pedido todavía no salió
  if (nro !== sorteo) throw new Error(`la página no es del sorteo ${sorteo}`);
  const f = fechaTexto(aTexto(lead[1]));
  const plus = p[0].trim().match(/^\d$|^0\d$/) ? p[0].trim().padStart(2, '0') : null;
  const fila = { sorteo, fecha: f && `${f.d}-${f.m}-${f.y}`, numero_plus: plus };
  MODS.forEach((c, i) => { fila[c] = p[i + 1] ? numeros(p[i + 1], 6, 0, 45) : null; });
  if (p.length !== 5 || !fila.fecha || !plus || MODS.some(c => !fila[c])) throw new Error('formato de números inesperado');
  return fila;
}

// Texto de una nota de c5n → ganadores, o null si sus números no coinciden con `fila`.
export function parsearNota(texto, fila) {
  // c5n cambia la redacción de nota a nota ("Números ganadores: 13 - 22", "Los números fueron: 16-19",
  // "6 aciertos: vacante . Premio: $X", "6 aciertos: Premio: Vacante. Pozo: $ X.-"): se busca cada
  // modalidad por sus números y se lee lo que dice al lado.
  const corte = /Match del|Desquite del|Sale o Sale del|N[ÚU]MERO PLUS/i;
  const [t, m, d, s] = ['Tradicional del', 'Match del', 'Desquite del', 'Sale o Sale del']
    .map((ini, i) => seccion(texto, ini, 6, fila[MODS[i]], corte));
  if (!t || !m || !d) return null;
  // Cada renglón "6 aciertos" se lee solo hasta el renglón siguiente (para no tomar datos de 5 aciertos).
  const seis = sec => {
    const r = renglon(sec, 6), g = ganadoresEn(r);
    return g ? [g, montoEn(r)] : null;
  };
  const [gt, gm, gd] = [t, m, d].map(seis);
  if (!gt || !gm || !gd) return null;
  // 5 y 4 aciertos: solo si el renglón dice claramente cuántos ganadores hubo; si no, quedan vacíos.
  const menores = {};
  for (const [sec, pre] of [[t, 'trad'], [m, 'match']]) {
    for (const k of [5, 4]) {
      const r = renglon(sec, k), g = ganadoresEn(r);
      menores[`${pre}_ganadores_${k}`] = g ?? '';
      menores[`${pre}_premio_${k}`] = g && g !== '0' ? montoEn(r) : '';
    }
  }
  return {
    ...premiosPorGanador(menores, saleOSale(s)),
    trad_ganadores_6: gt[0], trad_pozo_6: gt[1],
    match_ganadores_6: gm[0], match_pozo_6: gm[1],
    desq_ganadores_6: gd[0], desq_pozo_6: gd[1],
  };
}

// c5n publica el "Premio" de 5 y 4 aciertos a veces como pozo TOTAL del nivel (notas viejas) y a veces
// POR GANADOR (notas nuevas), con la misma palabra. El pozo de cada nivel es igual en Tradicional y Match,
// y eso permite saber cuál es: premios iguales con distinta cantidad de ganadores = total; ganadores × premio
// iguales = por ganador. Si no cuadra con ninguno, el premio queda vacío (no se guarda un monto dudoso).
// El Sale o Sale usa el modo que se deduzca de la misma nota.
export function premiosPorGanador(m, sos) {
  const o = { ...m, ...sos };
  const modo = {};
  for (const k of [5, 4]) {
    const gt = +m[`trad_ganadores_${k}`], pt = +m[`trad_premio_${k}`], gm = +m[`match_ganadores_${k}`], pm = +m[`match_premio_${k}`];
    if (!gt || !pt || !gm || !pm) modo[k] = 'sin';
    else if (gt === gm) modo[k] = pt === pm ? 'igual' : 'dudoso';
    else if (pt === pm) modo[k] = 'total';
    else modo[k] = Math.abs(gt * pt - gm * pm) / Math.max(gt * pt, gm * pm) < 0.001 ? 'cu' : 'dudoso';
  }
  const vistos = new Set(Object.values(modo).filter(x => x === 'cu' || x === 'total'));
  const nota = vistos.size === 1 && (!vistos.has('total') || (modo[5] === 'total' && modo[4] === 'total')) ? [...vistos][0] : null; // modo de toda la nota
  // Premios iguales en Tradicional y Match también pueden ser un copiar y pegar de c5n: "total" se acepta
  // solo si los dos niveles (5 y 4) lo confirman. Si no, ese nivel queda dudoso.
  const totalConfirmado = modo[5] === 'total' && modo[4] === 'total';
  if (!totalConfirmado) for (const k of [5, 4]) if (modo[k] === 'total') modo[k] = 'dudoso';
  const aplicar = (gan, pre, modoNivel) => {
    const g = +o[gan], p = +o[pre];
    if (!p) return;
    const usar = modoNivel === 'cu' || modoNivel === 'total' ? modoNivel : modoNivel === 'dudoso' ? null : nota;
    o[pre] = !usar || !g ? '' : usar === 'cu' ? String(p) : String(Math.round(p / g));
  };
  for (const k of [5, 4]) for (const pre of ['trad', 'match']) aplicar(`${pre}_ganadores_${k}`, `${pre}_premio_${k}`, modo[k]);
  aplicar('sos_ganadores', 'sos_premio', 'nota');
  return o;
}

// Sale o Sale paga al mayor nivel con ganadores (nunca queda vacante). Se baja de 6 a 4 solo si el nivel
// dice claramente 0 / vacante; ante cualquier redacción dudosa queda sin dato.
function saleOSale(s) {
  for (const k of [6, 5, 4]) {
    const r = s && renglon(s, k);
    if (r == null) continue;
    const g = ganadoresEn(r);
    if (g === null) break;
    if (g !== '0') return { sos_aciertos: String(k), sos_ganadores: g, sos_premio: montoEn(r) };
  }
  return { sos_aciertos: '', sos_ganadores: '', sos_premio: '' };
}

const SIN_DATO = { trad_ganadores_6: '?', match_ganadores_6: '?', desq_ganadores_6: '?' };

// Busca la nota de c5n del sorteo y devuelve los ganadores validados, o null.
export async function ganadores(fila, cache = new Map()) {
  const [, m, y] = fila.fecha.split('-');
  const urls = await urlsEnSitemaps(C5N, mesesSitemap(y, m), new RegExp(`/[^/]*loto[^/]*-sorteo-${fila.sorteo}-`), cache);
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
      fila = html && parsearNumeros(html, n);
    } catch (e) { avisos.push(`Sorteo ${n}: ${e.message}`); break; } // se guardan los anteriores
    if (!fila) break; // todavía no se sorteó
    const g = await ganadores(fila, cache).catch(() => null);
    if (!g) avisos.push(`Sorteo ${n}: ganadores sin confirmar (c5n sin nota o con números distintos)`);
    filas.push({ ...fila, ...(g || SIN_DATO) });
  }
  return { filas, avisos };
}
