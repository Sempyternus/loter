// Orquestador de "Actualizar estadísticas": por cada juego busca sorteos nuevos, los valida y
// los agrega arriba del CSV (el archivo va del más nuevo al más viejo). Nunca pisa datos: en los
// últimos sorteos solo completa celdas de ganadores que estén en '?' o vacías.
// Escritura segura: archivo temporal + fsync + rename; recién después guarda y rota el respaldo.
import { readFile, open, rename, mkdir, writeFile, readdir, unlink, rm, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { numeros } from './comun.js';
import * as quini6 from './quini6.js';
import * as lotoplus from './lotoplus.js';
import * as telekino from './telekino.js';

export const LECTORES = { quini6, lotoplus, telekino };
// Columnas agregadas después (niveles menores de premio): si el CSV no las tiene, se agregan al final.
const niveles = (pre, ks) => ks.flatMap(k => [`${pre}_ganadores_${k}`, `${pre}_premio_${k}`]);
export const COLUMNAS_NUEVAS = {
  quini6: [...niveles('trad', [5, 4]), ...niveles('seg', [5, 4]), 'ss_premio', 'extra_premio'],
  lotoplus: [...niveles('trad', [5, 4]), ...niveles('match', [5, 4]), 'sos_premio'],
  telekino: niveles('telekino', [14, 13, 12]),
};
// Columnas que, si valen '?', indican ganadores pendientes de completar.
const PENDIENTES = {
  quini6: ['trad_ganadores_6', 'seg_ganadores_6', 'rev_ganadores_6'],
  lotoplus: ['trad_ganadores_6', 'match_ganadores_6', 'desq_ganadores_6'],
  telekino: ['telekino_ganadores_15'],
};
// Columnas de números: [columnas, cantidad, mínimo, máximo].
export const NUMEROS = {
  quini6: [[['tradicional', 'la_segunda', 'revancha', 'siempre_sale'], 6, 0, 45]],
  lotoplus: [[['tradicional', 'match', 'desquite', 'sale_o_sale'], 6, 0, 45], [['numero_plus'], 1, 0, 9]],
  telekino: [[['telekino', 'rekino'], 15, 1, 25]],
};
const FORMATO_FECHA = { quini6: /^(\d{2})-(\d{2})-(\d{4})$/, lotoplus: /^(\d{2})-(\d{2})-(\d{4})$/, telekino: /^(\d{2})\/(\d{2})\/(\d{4})$/ };
const REVISAR_ULTIMOS = 6;
const RESPALDOS = 5;

export const pendiente = (juego, f) => PENDIENTES[juego].some(c => f[c] === '?');
// Fila a la que le falta algo que se puede reintentar: ganadores del premio mayor o los niveles menores.
export const incompleta = (juego, f) => pendiente(juego, f) || !f[COLUMNAS_NUEVAS[juego][0]];

// Copia en `f` solo los valores no vacíos de `g`, y solo sobre celdas que estén en '?' o vacías.
export function completarFila(f, g) {
  let cambio = false;
  for (const [c, v] of Object.entries(g)) {
    if (c in f && v != null && v !== '' && v !== '?' && v !== f[c] && (f[c] === '?' || f[c] === '')) { f[c] = String(v); cambio = true; }
  }
  return cambio;
}

export async function leerCsv(ruta) {
  const [cab, ...lineas] = (await readFile(ruta, 'utf8')).trim().split(/\r?\n/).filter(l => l.trim());
  const cols = cab.split(',');
  const filas = lineas.map((l, i) => {
    const v = l.split(',');
    if (v.length !== cols.length) throw new Error(`fila ${i + 2} con ${v.length} columnas (se esperaban ${cols.length})`);
    return Object.fromEntries(cols.map((c, j) => [c, v[j].trim()]));
  });
  return { cols, filas };
}

// Candado entre procesos (servidor y comando de completar historial): un archivo en la carpeta de datos.
// Si quedó de un corte (más de 30 minutos), se descarta.
const CANDADO = 'actualizando.lock';
export async function conCandado(dirData, fn) {
  const ruta = join(dirData, CANDADO);
  let fh;
  try { fh = await open(ruta, 'wx'); } catch (e) {
    if (e.code !== 'EEXIST') throw e;
    const viejo = Date.now() - (await stat(ruta)).mtimeMs > 30 * 60 * 1000;
    if (!viejo) throw new Error(`otra actualización en curso (si no hay ninguna, borrá ${CANDADO} en la carpeta de datos)`);
    await rm(ruta, { force: true });
    fh = await open(ruta, 'wx');
  }
  await fh.close();
  try { return await fn(); } finally { await rm(ruta, { force: true }); }
}

// En Windows, renombrar sobre un archivo que alguien está leyendo justo en ese momento falla: se reintenta.
async function renombrar(tmp, ruta) {
  for (let i = 0; ; i++) {
    try { return await rename(tmp, ruta); } catch (e) {
      if (i >= 20 || !['EPERM', 'EBUSY', 'EACCES'].includes(e.code)) throw e;
      await new Promise(r => setTimeout(r, 100));
    }
  }
}

export async function escribirCsv(dirData, juego, cols, filas) {
  const ruta = join(dirData, juego + '.csv');
  const tmp = ruta + '.tmp';
  const anterior = await readFile(ruta);
  const texto = [cols.join(','), ...filas.map(f => cols.map(c => f[c] ?? '').join(','))].join('\n') + '\n';
  try {
    const fh = await open(tmp, 'w');
    try { await fh.writeFile(texto, 'utf8'); await fh.sync(); } finally { await fh.close(); }
    await renombrar(tmp, ruta);
  } catch (e) {
    await rm(tmp, { force: true });
    throw new Error(`no se pudo guardar ${juego}.csv (${e.code || e.message}); el archivo quedó como estaba`);
  }
  // Respaldo de la versión anterior, solo si la escritura salió bien. Quedan los últimos RESPALDOS.
  const resp = join(dirData, 'respaldo');
  await mkdir(resp, { recursive: true });
  // Antes de agregar las columnas de niveles menores, una copia aparte que nunca se rota.
  const migra = join(resp, `antes-de-niveles-${juego}.csv`);
  const cabVieja = anterior.toString('utf8').split('\n', 1)[0].split(',');
  if (COLUMNAS_NUEVAS[juego].some(c => !cabVieja.includes(c)) && !(await stat(migra).catch(() => null))) await writeFile(migra, anterior);
  await writeFile(join(resp, `${juego}-${new Date().toISOString().replace(/[:.]/g, '-')}.csv`), anterior);
  const viejos = (await readdir(resp)).filter(f => f.startsWith(juego + '-')).sort();
  for (const f of viejos.slice(0, -RESPALDOS)) await unlink(join(resp, f));
}

const fechaReal = (juego, f) => {
  const x = FORMATO_FECHA[juego].exec(f || '');
  if (!x) return null;
  const d = new Date(Date.UTC(+x[3], +x[2] - 1, +x[1]));
  return d.getUTCDate() === +x[1] && d.getUTCMonth() === +x[2] - 1 ? d.getTime() : null;
};

// Valida numeración seguida, fechas reales y posteriores, y números en cantidad y rango.
export function validar(nuevas, ultimaFila, juego) {
  let previa = ultimaFila;
  for (const f of nuevas) {
    if (f.sorteo !== Number(previa.sorteo) + 1) throw new Error(`falta el sorteo ${Number(previa.sorteo) + 1} (llegó el ${f.sorteo})`);
    const t = fechaReal(juego, f.fecha);
    if (t === null) throw new Error(`fecha inválida en sorteo ${f.sorteo}: ${f.fecha}`);
    if (t <= fechaReal(juego, previa.fecha)) throw new Error(`fecha del sorteo ${f.sorteo} no es posterior a la del ${previa.sorteo}`);
    for (const [cols, cant, min, max] of NUMEROS[juego]) {
      for (const c of cols) if (!f[c] || numeros(f[c], cant, min, max) !== f[c]) throw new Error(`números inválidos en ${c} del sorteo ${f.sorteo}`);
    }
    previa = f;
  }
}

async function actualizarJuego(dirData, juego) {
  const L = LECTORES[juego];
  const { cols: leidas, filas } = await leerCsv(join(dirData, juego + '.csv'));
  const cols = [...leidas, ...COLUMNAS_NUEVAS[juego].filter(c => !leidas.includes(c))];
  for (const f of filas) for (const c of cols) f[c] ??= '';
  const { filas: nuevas, avisos } = await L.nuevos(Number(filas[0].sorteo));
  validar(nuevas, filas[0], juego);
  for (const f of nuevas) if (pendiente(juego, f) && !avisos.some(a => a.startsWith(`Sorteo ${f.sorteo}:`))) avisos.push(`Sorteo ${f.sorteo}: ganadores incompletos, se reintenta en la próxima actualización`);

  const { completados, avisos: avisosG } = await completar(juego, filas.slice(0, REVISAR_ULTIMOS));
  avisos.push(...avisosG);

  if (nuevas.length || completados.length) await escribirCsv(dirData, juego, cols, [...nuevas].reverse().concat(filas));
  return { juego, ok: true, nuevos: nuevas.map(f => f.sorteo), completados, avisos };
}

// Reintenta los ganadores de las filas incompletas (de a una, compartiendo la sesión con la fuente).
// Un error de la fuente no frena a las otras filas, pero se informa.
async function completar(juego, filas, lector = LECTORES[juego]) {
  const completados = [], avisos = [], cache = new Map();
  for (const f of filas) {
    if (!incompleta(juego, f)) continue;
    const g = await lector.ganadores(f, cache).catch(e => { avisos.push(`Sorteo ${f.sorteo}: no se pudieron revisar los ganadores (${e.message})`); return null; });
    if (g && completarFila(f, g)) completados.push(f.sorteo);
  }
  return { completados, avisos };
}

// Una sola vez (o cuando haga falta): completa ganadores y niveles menores en TODO el histórico.
// Uso: node server/actualizar/completar-historial.js [carpeta de datos]. Nunca pisa datos.
export function completarHistorial(dirData, juego, lector = LECTORES[juego]) {
  return conCandado(dirData, async () => {
    const { cols: leidas, filas } = await leerCsv(join(dirData, juego + '.csv'));
    const cols = [...leidas, ...COLUMNAS_NUEVAS[juego].filter(c => !leidas.includes(c))];
    for (const f of filas) for (const c of cols) f[c] ??= '';
    const { completados, avisos } = await completar(juego, filas, lector);
    if (completados.length || cols.length !== leidas.length) await escribirCsv(dirData, juego, cols, filas);
    return { juego, completados, avisos };
  });
}

let enCurso = null;

// Actualiza los juegos por separado (por defecto los tres): si uno falla, los otros siguen.
export function actualizarTodo(dirData, juegos = Object.keys(LECTORES)) {
  const fallo = j => e => ({ juego: j, ok: false, nuevos: [], completados: [], avisos: [`No se pudo actualizar: ${e.message}`] });
  enCurso ??= conCandado(dirData, () => Promise.all(juegos.map(j => actualizarJuego(dirData, j).catch(fallo(j)))))
    .catch(e => juegos.map(j => fallo(j)(e)))
    .finally(() => { enCurso = null; });
  return enCurso;
}
