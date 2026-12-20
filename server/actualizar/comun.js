// Utilidades compartidas por los lectores de fuentes: descarga, texto, números y fechas.
import { gunzipSync } from 'node:zlib';

const UA = 'Mozilla/5.0 (compatible; Loter/1.0)';

// Descarga con tiempo límite. gz: descomprime un .xml.gz. Devuelve null si la página no existe.
export async function descargar(url, { gz = false, ms = 20000 } = {}) {
  const r = await fetch(url, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(ms) });
  if (r.status === 404) return null;
  if (!r.ok) throw new Error(`${new URL(url).host} respondió ${r.status}`);
  const buf = Buffer.from(await r.arrayBuffer());
  return (gz && buf[0] === 0x1f && buf[1] === 0x8b ? gunzipSync(buf) : buf).toString('utf8');
}

export const aTexto = html => html
  .replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ').replace(/<[^>]+>/g, ' ')
  .replace(/&nbsp;|&#160;/g, ' ').replace(/\s+/g, ' ');

// "13 - 22 - 23" → '13 22 23' (siempre 2 dígitos). Devuelve null si no son `cant` números válidos.
export function numeros(txt, cant, min, max) {
  const n = (txt.match(/\d+/g) || []).map(Number);
  if (n.length !== cant || new Set(n).size !== cant || n.some(x => x < min || x > max)) return null;
  return n.sort((a, b) => a - b).map(x => String(x).padStart(2, '0')).join(' ');
}

// Notas de diarios (formato libre): busca una sección que empiece con `inicio`, la corta en `corte`
// y exige que su primera serie de `cant` números (separados por "-", ",", "y" o espacios) sea
// igual a `esperados`. Devuelve el texto que sigue a esos números, o null.
const SEP = '(?:\\s*[-–,]\\s*|\\s+y\\s+|\\s+)';
export function seccion(texto, inicio, cant, esperados, corte) {
  const serie = new RegExp(`(?<![\\d.])\\d{1,2}(?:${SEP}\\d{1,2}){${cant - 1}}(?![\\d.])`);
  for (const m of texto.matchAll(new RegExp(inicio, 'gi'))) {
    let s = texto.slice(m.index + m[0].length, m.index + 700);
    const c = s.search(corte);
    if (c >= 0) s = s.slice(0, c);
    const x = s.match(serie);
    if (x && numeros(x[0], cant, 0, 99) === esperados) return s.slice(x.index + x[0].length);
  }
  return null;
}

// "$ 3.300.978.290" o "1.306.854,50" → '3300978290'. Si los puntos de miles están mal
// (ej. "172.945.87", error de tipeo en una nota) devuelve '' para no guardar un monto falso.
// La coma solo se acepta como decimal (1 o 2 dígitos): "5,000,000" o "1,306" devuelven ''.
export function monto(s) {
  const limpio = (s || '').replace(/[^\d.,]/g, '').replace(/[.,]+$/, '');
  const [ent, dec, ...resto] = limpio.split(',');
  if (resto.length || (dec !== undefined && !/^\d{1,2}$/.test(dec))) return '';
  return /^\d{1,3}(\.\d{3})*$|^\d+$/.test(ent) ? ent.replace(/\./g, '') : '';
}
// Renglón "k aciertos ..." de una nota, cortado donde empieza el siguiente "N aciertos". null si no está.
export function renglon(texto, k) {
  const x = texto.match(new RegExp(`(?<!\\d)${k} aciertos:?(.*?)(?=(?<!\\d)\\d{1,2} aciertos|$)`, 'i'));
  return x ? x[1].slice(0, 200) : null;
}
// Ganadores dentro de un renglón: vacante / sin ganadores → '0'; "12 ganadores" → '12'; otra redacción → null.
export function ganadoresEn(r) {
  if (r == null) return null;
  // La cantidad va justo antes de "ganad", sin "$" adelante ni punto final ("$ 2.817.327. Ganadores" no vale).
  const x = r.match(/(?<![\d.,$]|\$ )(\d{1,3}(?:\.\d{3})+|\d+) ganad/i);
  if (x) return x[1].replace(/\D/g, '');
  return /vacante|sin ganador|ning[uú]n ganador/i.test(r) ? '0' : null;
}
// Primer monto "$ X" de un renglón ('' si no hay).
// Si el número sigue con un guion y más dígitos ("$606-758", error de tipeo) devuelve ''.
// Monto pegado a "c/u" o "cada uno" ("$601.400 c/u"): asegura que es premio por ganador y no un pozo.
export const montoCu = r => { const x = (r || '').match(/\$ ?([\d.,]+)\s*(?:c\/u|cada uno)/i); return x ? monto(x[1]) : ''; };
export const montoEn = r => { const x = (r || '').match(/\$ ?([\d.,]+)([-–]\d)?/); return x && !x[2] ? monto(x[1]) : ''; };

// "Vacante" → '0'; "1.130" → '1130'.
export const cantidad = s => (/vacante/i.test(s) ? '0' : s.replace(/\D/g, ''));

const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
// "16 de diciembre de 2026" → {d:'16', m:'12', y:'2026'}
export function fechaTexto(t) {
  const x = t.match(/(\d{1,2}) de (\p{L}+) de (\d{4})/iu);
  const m = x && MESES.indexOf(x[2].toLowerCase()) + 1;
  return m ? { d: x[1].padStart(2, '0'), m: String(m).padStart(2, '0'), y: x[3] } : null;
}

// Sitemaps mensuales (mes del sorteo y el siguiente, por si la nota salió después).
export function mesesSitemap(y, m) {
  const sig = m === '12' ? [String(+y + 1), '01'] : [y, String(+m + 1).padStart(2, '0')];
  return [y + m, sig.join('')];
}

// Busca en los sitemaps de un sitio las URLs que cumplen la regex `clave` (cachea por corrida).
export async function urlsEnSitemaps(base, meses, clave, cache) {
  const urls = [];
  for (const ym of meses) {
    const url = `${base}/sitemap/news-full/sitemap-${ym}.xml.gz`;
    if (!cache.has(url)) cache.set(url, await descargar(url, { gz: true }).catch(() => null) ?? '');
    for (const [, u] of cache.get(url).matchAll(/<loc>([^<]+)<\/loc>/g)) if (clave.test(u)) urls.push(u);
  }
  return urls;
}
