// Quini 6: números y ganadores de quini-6-resultados.com.ar (todo en la misma página).
import { descargar, aTexto, numeros, monto, cantidad } from './comun.js';

const BASE = 'https://www.quini-6-resultados.com.ar';
const N6 = '((?:\\d{1,2} - ){5}\\d{1,2})';

// Lista de sorteos publicados: [{ sorteo, fecha:'dd-mm-yyyy', url }]
export async function publicados() {
  const paginas = await Promise.all([BASE + '/', BASE + '/quini6/sorteos-anteriores.aspx'].map(u => descargar(u)));
  const vistos = new Map();
  for (const h of paginas) {
    for (const [ruta, n, f] of (h || '').matchAll(/quini6\/sorteo-(\d+)-del-dia-(\d{2}-\d{2}-\d{4})\.htm/g)) {
      vistos.set(Number(n), { sorteo: Number(n), fecha: f, url: `${BASE}/${ruta}` });
    }
  }
  return [...vistos.values()];
}

// Texto de la página → fila del CSV. Lanza error si no están los números.
export function parsear(texto, sorteo, fecha) {
  // El título dice "Sorteo: N del <día> d-m-yyyy" (sin ceros): tienen que coincidir número y fecha.
  const t = texto.match(new RegExp(`Sorteo:? ${sorteo} del \\S+ (\\d{1,2})-(\\d{1,2})-(\\d{4})`, 'i'));
  const f = t && [t[1], t[2]].map(x => x.padStart(2, '0')).concat(t[3]).join('-');
  if (f !== fecha) throw new Error(`la página no es del sorteo ${sorteo} del ${fecha}`);
  const x = texto.match(new RegExp(`SORTEO TRADICIONAL ${N6} LA SEGUNDA DEL QUINI ${N6} SORTEO REVANCHA ${N6} QUINI QUE SIEMPRE SALE ${N6}`, 'i'));
  const cols = ['tradicional', 'la_segunda', 'revancha', 'siempre_sale'];
  const fila = { sorteo, fecha };
  cols.forEach((c, i) => { fila[c] = x && numeros(x[i + 1], 6, 0, 45); });
  if (cols.some(c => !fila[c])) throw new Error('no se encontraron los números');

  const g = texto.split(/Detalle de Ganadores/i)[1] || '';
  // Renglones "aciertos ganadores $ premio". Los de 5 y 4 van seguidos del de 6 (si faltan, quedan vacíos).
  const N = '(Vacante|[\\d.]+) \\$ ?([\\d.,]+)';
  const premio6 = (inicio, pre, menores) => {
    const m = g.match(new RegExp(`${inicio} 6 ${N}${menores ? `(?: 5 ${N} 4 ${N})?` : ''}`, 'i'));
    fila[pre + '_ganadores_6'] = m ? cantidad(m[1]) : '?';
    fila[pre + '_pozo_6'] = m ? monto(m[2]) : '';
    if (!menores) return;
    for (const [k, i] of [[5, 3], [4, 5]]) {
      fila[`${pre}_ganadores_${k}`] = m?.[i] ? cantidad(m[i]) : '';
      fila[`${pre}_premio_${k}`] = m?.[i] && cantidad(m[i]) !== '0' ? monto(m[i + 1]) : '';
    }
  };
  premio6('SORTEO TRADICIONAL', 'trad', true);
  premio6('LA SEGUNDA DEL QUINI(?: 6)?', 'seg', true);
  premio6('REVANCHA', 'rev', false);
  const ss = g.match(/SIEMPRE SALE (\d) ([\d.]+) \$ ?([\d.,]+)?/i);
  fila.ss_aciertos = ss ? ss[1] : '';
  fila.ss_ganadores = ss ? cantidad(ss[2]) : '';
  fila.ss_premio = ss?.[3] ? monto(ss[3]) : '';
  const ex = g.match(/POZO EXTRA - ([\d.]+) \$ ?([\d.,]+)?/i);
  fila.extra_ganadores = ex ? cantidad(ex[1]) : '';
  fila.extra_premio = ex?.[2] ? monto(ex[2]) : '';
  return fila;
}

// Devuelve { filas, avisos } con los sorteos posteriores a `ultimo`, del más viejo al más nuevo.
export async function nuevos(ultimo) {
  const avisos = [], filas = [];
  const lista = (await publicados()).filter(p => p.sorteo > ultimo).sort((a, b) => a.sorteo - b.sorteo);
  for (const p of lista) {
    try {
      const html = await descargar(p.url);
      if (!html) { avisos.push(`Sorteo ${p.sorteo}: la página no existe todavía`); break; }
      filas.push(parsear(aTexto(html), p.sorteo, p.fecha));
    } catch (e) { avisos.push(`Sorteo ${p.sorteo}: ${e.message}`); break; } // se guardan los anteriores
  }
  return { filas, avisos };
}

// Reintenta los ganadores de un sorteo ya cargado que quedó sin ese dato.
export async function ganadores(fila) {
  const [d, m, y] = fila.fecha.split('-');
  const html = await descargar(`${BASE}/quini6/sorteo-${fila.sorteo}-del-dia-${d}-${m}-${y}.htm`);
  const nueva = html && parsear(aTexto(html), fila.sorteo, fila.fecha);
  const iguales = nueva && ['tradicional', 'la_segunda', 'revancha', 'siempre_sale'].every(c => nueva[c] === fila[c]);
  return iguales ? nueva : null; // completarFila solo usa los valores que no estén vacíos
}
