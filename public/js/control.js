// Lógica pura del control de boletas (sin DOM): se prueba con `npm test`.
// premio: true = ganó · false = no · null = depende de un dato que no tenemos.
import { JUEGOS } from './reglas.js';

const pesos = v => '$' + Number(v).toLocaleString('es-AR');

// En el CSV: número de ganadores, '0' vacante, 'I' vacante deducida, '?' o vacío sin dato.
export function textoGanadores(v) {
  if (!v || v === '?') return 'sin dato de ganadores';
  if (v === '0' || v === 'I') return 'quedó vacante';
  return `${Number(v).toLocaleString('es-AR')} ganador${v === '1' ? '' : 'es'}`;
}

// "15 ganadores, $3.801.993 c/u" · "1 ganador, $X" · solo ganadores si no hay monto.
const conPremio = (g, p) => `${textoGanadores(g)}${p ? `, ${pesos(p)}${g === '1' ? '' : ' c/u'}` : ''}`;

// Ganadores del sorteo en cada nivel que paga ("6: vacante · 5: 15 ganadores, $X c/u · ..."), si la fuente los publicó.
export function tablaGanadores(m, s) {
  if (!m.paga || !m.pre || m.paga.length < 2) return '';
  const menores = m.paga.slice(1).filter(k => s[`${m.pre}_ganadores_${k}`]);
  if (!menores.length) return '';
  return [`${m.paga[0]}: ${textoGanadores(s[m.gan])}`,
    ...menores.map(k => `${k}: ${conPremio(s[`${m.pre}_ganadores_${k}`], s[`${m.pre}_premio_${k}`])}`)].join(' · ');
}

function evaluar(m, n, s, cantidad) {
  if (m.paga) {
    if (!m.paga.includes(n)) return { premio: false, nota: '' };
    if (n !== m.paga[0]) {
      const g = m.pre && s[`${m.pre}_ganadores_${n}`], p = m.pre && s[`${m.pre}_premio_${n}`];
      if (p && g !== '0') return { premio: true, nota: `Premio de ${n} aciertos: ${pesos(p)} (${textoGanadores(g)} en ese sorteo)` };
      return { premio: true, nota: `Premio de ${n} aciertos (monto en el extracto oficial)` };
    }
    const pozo = s[m.pozo] ? ` · pozo ${pesos(s[m.pozo])}` : '';
    return { premio: true, nota: `¡Premio mayor! Según los datos: ${textoGanadores(s[m.gan])}${pozo}` };
  }
  if (m.pagaMaximo) {
    if (!s[m.pagaMaximo]) {
      return n === cantidad ? { premio: true, nota: 'Acertaste todos' } : { premio: null, nota: 'Sin dato de cuántos aciertos pagó' };
    }
    const obj = Number(s[m.pagaMaximo]);
    return n >= obj
      ? { premio: true, nota: `Pagó a ${obj} aciertos (${conPremio(s[m.gan], s[m.premio])})` }
      : { premio: false, nota: `Pagó a ${obj} aciertos` };
  }
  // Rekino: paga 15; si nadie acierta 15, se reparte entre los de 14.
  if (n === 15) return { premio: true, nota: '¡Premio mayor!' };
  if (n === 14) {
    const cu = s[m.premioCu] ? ` de ${pesos(s[m.premioCu])} c/u` : '';
    return { premio: null, nota: `Cobrás si nadie acertó 15. Ese sorteo pagó a ${s[m.gan] || '?'} ganadores${cu}` };
  }
  return { premio: false, nota: '' };
}

const fila = (clave, nombre, sorteados, numeros, extra) =>
  ({ clave, nombre, sorteados, aciertos: numeros.filter(n => sorteados.includes(n)), ...extra });

// jugada = { numeros: [..], plus?: n } · modalidades = claves jugadas (por defecto todas).
export function controlar(juego, jugada, sorteo, modalidades) {
  const J = JUEGOS[juego];
  const jugadas = modalidades ?? J.modalidades.map(m => m.clave);
  const resultados = J.modalidades.filter(m => jugadas.includes(m.clave)).map(m => {
    const r = fila(m.clave, m.nombre, sorteo[m.clave], jugada.numeros);
    return { ...r, ...evaluar(m, r.aciertos.length, sorteo, J.cantidad), ganadores: tablaGanadores(m, sorteo) };
  });

  if (J.extra && J.extra.de.every(c => jugadas.includes(c))) {
    const union = [...new Set(J.extra.de.flatMap(c => sorteo[c]))].sort((a, b) => a - b);
    const r = fila('extra', J.extra.nombre, union, jugada.numeros);
    const gano = r.aciertos.length === J.cantidad;
    resultados.push({ ...r, premio: gano, nota: gano ? `Se reparte entre ${conPremio(sorteo[J.extra.gan] || '?', sorteo[J.extra.premio])}` : 'Paga si juntás los 6 sumando Tradicional, Segunda y Revancha' });
  }

  if (J.plus && jugada.plus != null) {
    const acerto = jugada.plus === sorteo.numero_plus;
    const mayor = resultados.some(r => J.plus.con.includes(r.clave) && r.aciertos.length === J.cantidad);
    resultados.push({
      clave: 'plus', nombre: 'Número Plus', sorteados: [sorteo.numero_plus], aciertos: acerto ? [jugada.plus] : [],
      premio: acerto && mayor,
      nota: !acerto ? '' : mayor ? 'Premio extra por el Número Plus' : 'Acertaste el Número Plus, pero solo paga si además acertás los 6 en alguna modalidad',
    });
  }

  return {
    sorteo: sorteo.sorteo, fecha: sorteo.fecha, resultados,
    gano: resultados.some(r => r.premio === true),
    posible: resultados.some(r => r.premio === null),
  };
}
