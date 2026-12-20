// Telekino y Rekino: fuente oficial, telekino.com.ar/Resultados (Lotería de la Provincia de Buenos Aires).
// La página se arma en el navegador (Blazor), así que se lee con un navegador sin pantalla. Muestra los
// últimos 7 sorteos en un selector; se elige cada uno y se lee el texto visible.
import { numeros, monto, cantidad, conNavegador } from './comun.js';

const PAGINA = 'https://www.telekino.com.ar/Resultados';
const SIN_DATO = { telekino_ganadores_15: '?' };

// Renglones "NN ACIERTOS\t<VACANTE|ganadores>\t$ <monto>" de una tabla.
const tabla = s => [...s.matchAll(/^(\d\d) ACIERTOS\t(VACANTE|[\d.]+)\t\$ ?([\d.]+)/gim)].map(m => ({ k: +m[1], g: cantidad(m[2]), m: m[3] }));
const bolillas = s => s.split('\n').map(l => l.trim()).filter(l => /^\d\d$/.test(l));

// Texto visible de la página con el sorteo `sorteo` elegido → fila del CSV.
export function parsear(texto, sorteo) {
  const t = texto.replace(/\r/g, '');
  const cab = t.match(new RegExp(`\\n${sorteo}[ \\t]*\\n\\s*(\\d\\d/\\d\\d/\\d{4})\\n`));
  if (!cab) throw new Error(`la página no muestra el sorteo ${sorteo}`);
  const desde = t.slice(cab.index + cab[0].length);
  const partes = desde.split(/CATEGOR[IÍ]A\t/);
  if (partes.length < 3) throw new Error(`formato inesperado en la página del sorteo ${sorteo}`);
  const fila = { sorteo, fecha: cab[1], telekino: numeros(bolillas(partes[0]).join(' '), 15, 1, 25) };
  // partes[1]: premios del Telekino y después las bolillas del Rekino; partes[2]: premio del Rekino.
  const corte = partes[1].search(/\n\s*\n\s*\d\d\n/);
  fila.rekino = corte < 0 ? null : numeros(bolillas(partes[1].slice(corte)).join(' '), 15, 1, 25);
  if (!fila.telekino || !fila.rekino) throw new Error(`números inválidos en la página del sorteo ${sorteo}`);

  const tk = tabla(partes[1].slice(0, corte));
  const nivel = k => tk.find(x => x.k === k);
  const p15 = nivel(15);
  // El Rekino nunca queda vacante: paga al mayor nivel con ganadores (la tabla muestra solo ese).
  const rk = tabla(partes[2].split(/PREMIO REKINO/i)[0]).filter(x => +x.g > 0).sort((a, b) => b.k - a.k)[0];
  if (!p15 || p15.g == null || !rk) return { ...fila, ...SIN_DATO }; // premios todavía no publicados
  fila.telekino_ganadores_15 = p15.g;
  fila.telekino_premio_15 = p15.g !== '0' ? monto(p15.m) : ''; // vacante: el monto es el pozo, no se guarda como premio
  fila.rekino_ganadores = rk.g;
  fila.rekino_premio_cu = monto(rk.m);
  for (const k of [14, 13, 12]) {
    const x = nivel(k);
    fila[`telekino_ganadores_${k}`] = x?.g ?? '';
    fila[`telekino_premio_${k}`] = x?.g && x.g !== '0' ? monto(x.m) : '';
  }
  return fila;
}

// Abre la página y devuelve { sorteos: [n...], textos: Map(n → texto), fallas: Map(n → motivo) } de los sorteos
// pedidos que estén (pedidos = null: todos). El texto de cada sorteo se toma cuando la página muestra ese número
// y queda quieta (dos lecturas iguales). Un sorteo que no se pudo leer no descarta a los demás.
export async function leerPagina(pedidos = null) {
  return conNavegador(async p => {
    await p.ir(PAGINA);
    const espera = `new Promise(r => setTimeout(r, 400))`;
    let sorteos = [];
    for (let i = 0; i < 60 && !sorteos.length; i++) {
      await p.evaluar(espera);
      sorteos = (await p.evaluar(`(() => { const s = document.querySelector('select'); return s && /ACIERTOS/.test(document.body.innerText) ? [...s.options].map(o => +o.value) : []; })()`)) ?? [];
    }
    if (!sorteos.length) throw new Error('la página de telekino.com.ar no cargó los resultados');
    const textos = new Map(), fallas = new Map();
    for (const n of (pedidos ?? sorteos).filter(n => sorteos.includes(n))) {
      // La página primero se ve y después se "conecta": un cambio antes de eso se pierde, así que se repite.
      const elegir = `(() => { const s = document.querySelector('select'); s.value = '${n}'; s.dispatchEvent(new Event('change', { bubbles: true })); })()`;
      let previo = null;
      for (let i = 0; i < 60; i++) {
        if (i % 5 === 0) await p.evaluar(elegir);
        await p.evaluar(espera);
        const t = await p.evaluar(`document.querySelector('select').value === '${n}' ? document.body.innerText : ''`);
        if (t && new RegExp(`\\n${n}[ \\t]*\\n\\s*\\d\\d/`).test(t) && t === previo) { textos.set(n, t); break; }
        previo = t;
      }
      if (!textos.has(n)) fallas.set(n, 'la página no mostró el sorteo');
    }
    return { sorteos, textos, fallas };
  });
}

// Fila oficial del sorteo n, o null si la página no lo muestra (solo los últimos 7). Una sola visita por `cache`.
export async function oficial(n, cache = new Map()) {
  if (!cache.has('telekino')) cache.set('telekino', leerPagina());
  const { textos, fallas } = await cache.get('telekino');
  if (fallas.has(n)) throw new Error(`Sorteo ${n}: ${fallas.get(n)}`);
  return textos.has(n) ? parsear(textos.get(n), n) : null;
}

// Reintenta los ganadores de un sorteo ya cargado (solo si la fuente trae la misma fecha y los mismos números).
export async function ganadores(fila, cache = new Map()) {
  const nueva = await oficial(Number(fila.sorteo), cache);
  const iguales = nueva && ['fecha', 'telekino', 'rekino'].every(c => nueva[c] === fila[c]);
  return iguales && nueva.telekino_ganadores_15 !== '?' ? nueva : null;
}

// Sorteos posteriores a `ultimo`, del más viejo al más nuevo. Si la fuente no responde, o el sorteo siguiente
// ya no figura (la página muestra solo los últimos 7), lanza error. `leer`: para tests.
export async function nuevos(ultimo, leer = leerPagina) {
  const pedidos = Array.from({ length: 10 }, (_, i) => ultimo + 1 + i);
  const { sorteos, textos, fallas } = await leer(pedidos);
  if (Math.max(...sorteos) > ultimo && !sorteos.includes(ultimo + 1)) {
    throw new Error(`Sorteo ${ultimo + 1}: no figura en telekino.com.ar (muestra solo los últimos 7, desde el ${Math.min(...sorteos)})`);
  }
  const avisos = [], filas = [];
  for (const n of pedidos.filter(n => sorteos.includes(n))) {
    try {
      if (!textos.has(n)) throw new Error(fallas.get(n) ?? 'la página no lo mostró');
      filas.push(parsear(textos.get(n), n));
    } catch (e) {
      if (!filas.length) throw new Error(`Sorteo ${n}: ${e.message}`);
      avisos.push(`Sorteo ${n}: ${e.message}`); break; // se guardan los anteriores
    }
  }
  return { filas, avisos };
}
