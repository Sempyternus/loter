// Carga y normaliza los CSV de data/. Fechas → 'yyyy-mm-dd'; números → arrays de enteros.
// Orden de salida: del sorteo más nuevo al más viejo.
const COLS_NUMEROS = {
  quini6: ['tradicional', 'la_segunda', 'revancha', 'siempre_sale'],
  lotoplus: ['tradicional', 'match', 'desquite', 'sale_o_sale'],
  telekino: ['telekino', 'rekino'],
};

// Quini 6 y Loto Plus usan dd-mm-yyyy; Telekino dd/mm/yyyy.
export const normFecha = f => {
  const [d, m, y] = f.split(/[-/]/);
  return `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
};

export function parsearCsv(texto, juego) {
  const [cabecera, ...filas] = texto.trim().split(/\r?\n/);
  const cols = cabecera.split(',');
  return filas.map(linea => {
    const v = linea.split(',');
    const o = Object.fromEntries(cols.map((c, i) => [c, (v[i] ?? '').trim()]));
    for (const c of COLS_NUMEROS[juego]) o[c] = o[c].split(' ').map(Number);
    o.sorteo = Number(o.sorteo);
    o.fecha = normFecha(o.fecha);
    if (juego === 'lotoplus') o.numero_plus = Number(o.numero_plus);
    return o;
  }).sort((a, b) => b.sorteo - a.sorteo);
}

export async function cargarJuego(juego) {
  const r = await fetch(`data/${juego}.csv`, { cache: 'no-cache' });
  if (!r.ok) throw new Error(`No se pudo leer data/${juego}.csv`);
  return parsearCsv(await r.text(), juego);
}
