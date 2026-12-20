// Estadísticas de cada juego (lógica pura, sin DOM): misma lógica que referencia/analisis_*.py.
// `sorteos` viene de datos.js: del más nuevo al más viejo, números como arrays de enteros.
import { JUEGOS } from './reglas.js';

// Criterios de "jugada rara" y modalidad de referencia para el atraso.
const CRITERIOS = {
  quini6: { consecutivos: 3, suma: [83, 182], pares: 'todos', mitades: 22, decena: 4, repetidos: [3, null], todas: true },
  lotoplus: { consecutivos: 3, suma: [83, 182], pares: 'todos', mitades: 22, decena: 4, repetidos: [3, null], todas: true },
  telekino: { consecutivos: 8, suma: [164, 224], pares: [4, 10], repetidos: [11, 7], coincidencia: 12 },
};
const MODS = juego => JUEGOS[juego].modalidades.map(m => [m.clave, m.nombre]);
const dd = n => String(n).padStart(2, '0');
const lista = l => l.map(dd).join(' - ');

// Frecuencia por número y modalidad, desvío contra el promedio, atraso (sorteos sin salir en la
// primera modalidad) y ranking (1 = el más salido; empates comparten puesto).
export function frecuencias(juego, sorteos) {
  const J = JUEGOS[juego], mods = MODS(juego);
  const filas = [];
  for (let n = J.min; n <= J.max; n++) {
    const por = Object.fromEntries(mods.map(([c]) => [c, sorteos.filter(s => s[c].includes(n)).length]));
    const atraso = sorteos.findIndex(s => s[mods[0][0]].includes(n));
    filas.push({ numero: n, por, total: Object.values(por).reduce((a, b) => a + b, 0), atraso: atraso < 0 ? sorteos.length : atraso });
  }
  const esperado = filas.reduce((a, f) => a + f.total, 0) / filas.length;
  for (const f of filas) {
    f.desvio = f.total - esperado;
    f.ranking = 1 + filas.filter(o => o.total > f.total).length;
  }
  return { filas, esperado };
}

// Ganadores y vacantes del premio mayor por modalidad. '0' e 'I' = vacante, '?' = sin dato.
export function premiosMayores(juego, sorteos) {
  return JUEGOS[juego].modalidades.filter(m => m.paga).map(m => {
    const v = sorteos.map(s => s[m.gan]);
    const vacantes = v.filter(x => x === '0' || x === 'I').length;
    const sinDato = v.filter(x => !x || x === '?').length;
    const conGanador = sorteos.filter(s => Number(s[m.gan]) > 0)
      .map(s => ({ sorteo: s.sorteo, fecha: s.fecha, ganadores: Number(s[m.gan]), pozo: Number(s[m.pozo]) || null }));
    const conocidos = v.length - sinDato;
    return { clave: m.clave, nombre: m.nombre, vacantes, sinDato, conGanador, pctVacantes: conocidos ? vacantes / conocidos : null };
  });
}

const resumir = l => ({ prom: l.reduce((a, b) => a + b, 0) / l.length, min: Math.min(...l), max: Math.max(...l) });

// Ganadores de los niveles que publican las fuentes (sin el premio mayor, que está en premiosMayores):
// [{ modalidad, nivel (aciertos), con (sorteos con dato), ganadores: {prom,min,max}, premio: {prom,min,max} | null }].
// El premio es por ganador y solo cuenta sorteos con ganadores. Niveles sin ningún dato no aparecen.
export function ganadoresPorNivel(juego, sorteos) {
  const J = JUEGOS[juego], out = [];
  const agregar = (modalidad, nivel, gan, premio, filtro = () => true) => {
    const filas = sorteos.filter(s => filtro(s) && /^\d+$/.test(s[gan] ?? ''));
    if (!filas.length) return;
    const p = premio ? filas.filter(s => +s[gan] > 0 && +s[premio] > 0).map(s => +s[premio]) : [];
    out.push({ modalidad, nivel, con: filas.length, ganadores: resumir(filas.map(s => +s[gan])), premio: p.length ? resumir(p) : null });
  };
  for (const m of J.modalidades) {
    if (m.paga && m.pre) for (const k of m.paga.slice(1)) agregar(m.nombre, k, `${m.pre}_ganadores_${k}`, `${m.pre}_premio_${k}`);
    if (m.pagaMaximo) {
      const niveles = [...new Set(sorteos.map(s => s[m.pagaMaximo]).filter(Boolean))].map(Number).sort((a, b) => b - a);
      for (const k of niveles) agregar(m.nombre, k, m.gan, m.premio, s => s[m.pagaMaximo] === String(k));
    }
    if (m.rekino) agregar(m.nombre, null, m.gan, m.premioCu);
  }
  if (J.extra) agregar(J.extra.nombre, J.cantidad, J.extra.gan, J.extra.premio);
  return out;
}

function mayorSerie(l) {
  let run = 1, best = 1;
  for (let i = 1; i < l.length; i++) { run = l[i] - l[i - 1] === 1 ? run + 1 : 1; best = Math.max(best, run); }
  return best;
}

// Jugadas raras: devuelve [{ sorteo, fecha, modalidad, numeros, suma, pares, motivos: [] }].
export function jugadasRaras(juego, sorteos) {
  const C = CRITERIOS[juego], mods = MODS(juego), J = JUEGOS[juego];
  const out = [], previo = {};
  for (const s of [...sorteos].reverse()) { // del más viejo al más nuevo, para comparar con el anterior
    for (const [c, nombre] of mods) {
      const l = [...s[c]].sort((a, b) => a - b), por = [];
      const serie = mayorSerie(l);
      if (serie >= C.consecutivos) por.push(`${serie} números consecutivos`);
      const suma = l.reduce((a, b) => a + b, 0);
      if (suma < C.suma[0]) por.push(`suma muy baja (${suma})`);
      if (suma > C.suma[1]) por.push(`suma muy alta (${suma})`);
      const pares = l.filter(x => x % 2 === 0).length;
      if (C.pares === 'todos') {
        if (pares === l.length) por.push('todos pares');
        if (pares === 0) por.push('todos impares');
      } else {
        if (pares <= C.pares[0]) por.push(`solo ${pares} pares`);
        if (pares >= C.pares[1]) por.push(`${pares} pares`);
      }
      if (C.mitades != null) {
        if (Math.max(...l) <= C.mitades) por.push(`todos en la mitad baja (00-${C.mitades})`);
        if (Math.min(...l) > C.mitades) por.push(`todos en la mitad alta (${C.mitades + 1}-${J.max})`);
      }
      if (C.decena) {
        const dec = [0, 0, 0, 0, 0];
        l.forEach(x => dec[Math.floor(x / 10)]++);
        const max = Math.max(...dec), d = dec.indexOf(max) * 10;
        if (max >= C.decena) por.push(`${max} números en la misma decena (${dd(d)}-${dd(Math.min(d + 9, J.max))})`);
      }
      if (previo[c]) {
        const rep = l.filter(x => previo[c].includes(x));
        if (rep.length >= C.repetidos[0]) por.push(`repite ${rep.length} números del sorteo anterior`);
        if (C.repetidos[1] != null && rep.length <= C.repetidos[1]) por.push(`solo repite ${rep.length} números del sorteo anterior`);
      }
      previo[c] = l;
      if (por.length) out.push({ sorteo: s.sorteo, fecha: s.fecha, modalidad: nombre, numeros: lista(l), suma, pares, motivos: por });
    }
    if (C.todas) {
      const comunes = mods.map(([c]) => s[c]).reduce((a, b) => a.filter(x => b.includes(x))).sort((a, b) => a - b);
      if (comunes.length) out.push({ sorteo: s.sorteo, fecha: s.fecha, modalidad: 'Las 4 modalidades', numeros: lista(comunes), motivos: [`El ${lista(comunes)} salió en las 4 modalidades la misma noche`] });
    }
    if (C.coincidencia) {
      const co = s.telekino.filter(x => s.rekino.includes(x)).length;
      if (co >= C.coincidencia) out.push({ sorteo: s.sorteo, fecha: s.fecha, modalidad: 'Ambos', numeros: '—', motivos: [`Telekino y Rekino coincidieron en ${co} de 15 números`] });
    }
  }
  return out.reverse(); // del más nuevo al más viejo, como el resto de la app
}

// --- Prueba chi-cuadrado de uniformidad ---
// p-valor = Q(gl/2, x/2): función gamma incompleta regularizada superior (Numerical Recipes).
function lnGamma(z) {
  const c = [76.18009172947146, -86.50532032941677, 24.01409824083091, -1.231739572450155, 0.1208650973866179e-2, -0.5395239384953e-5];
  let x = z, y = z, tmp = x + 5.5;
  tmp -= (x + 0.5) * Math.log(tmp);
  let ser = 1.000000000190015;
  for (const ci of c) ser += ci / ++y;
  return -tmp + Math.log(2.5066282746310005 * ser / x);
}
function gammaQ(a, x) {
  if (x <= 0) return 1;
  if (x < a + 1) { // serie
    let sum = 1 / a, del = sum;
    for (let n = 1; n < 500; n++) { del *= x / (a + n); sum += del; if (Math.abs(del) < Math.abs(sum) * 1e-14) break; }
    return 1 - sum * Math.exp(-x + a * Math.log(x) - lnGamma(a));
  }
  let b = x + 1 - a, c = 1e300, d = 1 / b, h = d; // fracción continua
  for (let i = 1; i < 500; i++) {
    const an = -i * (i - a); b += 2;
    d = an * d + b; if (Math.abs(d) < 1e-300) d = 1e-300;
    c = b + an / c; if (Math.abs(c) < 1e-300) c = 1e-300;
    d = 1 / d; const del = d * c; h *= del;
    if (Math.abs(del - 1) < 1e-14) break;
  }
  return Math.exp(-x + a * Math.log(x) - lnGamma(a)) * h;
}
export function chiCuadrado(observados) {
  const esperado = observados.reduce((a, b) => a + b, 0) / observados.length;
  const x2 = observados.reduce((a, o) => a + (o - esperado) ** 2 / esperado, 0);
  const gl = observados.length - 1;
  return { x2, gl, p: gammaQ(gl / 2, x2 / 2) };
}

// Resumen general del juego.
export function resumen(juego, sorteos) {
  const mods = MODS(juego);
  const fr = frecuencias(juego, sorteos);
  const chi = chiCuadrado(fr.filas.map(f => f.total));
  const combinaciones = sorteos.flatMap(s => mods.map(([c]) => s[c]));
  const r = {
    sorteos: sorteos.length,
    desde: sorteos.at(-1)?.fecha, hasta: sorteos[0]?.fecha,
    sumaPromedio: combinaciones.reduce((a, l) => a + l.reduce((x, y) => x + y, 0), 0) / combinaciones.length,
    chi, azar: chi.p >= 0.05,
  };
  // Rekino: un único ganador en la semana = acertó los 15 (si no, se reparte entre los de 14).
  if (juego === 'telekino') r.rekino15 = sorteos.filter(s => s.rekino_ganadores === '1').length;
  if (JUEGOS[juego].plus) {
    const plus = Array(10).fill(0);
    sorteos.forEach(s => plus[s.numero_plus]++);
    r.chiPlus = chiCuadrado(plus);
  }
  return r;
}
