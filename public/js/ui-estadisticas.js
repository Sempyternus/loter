// Pantalla "Estadísticas": resumen, más/menos salidos, atraso, ganadores, jugadas raras y frecuencias.
// "Exportar PDF" usa la impresión del navegador (Guardar como PDF), con estilos de css/app.css @media print.
import { JUEGOS } from './reglas.js';
import * as E from './estadisticas.js';

const $ = id => document.getElementById(id);
const dd = n => String(n).padStart(2, '0');
const fechaAR = f => (f ? f.split('-').reverse().join('/') : '');
const pct = x => (x == null ? 'sin dato' : `${Math.round(x * 100)}%`);
const pesos = v => (v ? '$' + Number(v).toLocaleString('es-AR') : '—');
const p2 = x => x.toLocaleString('es-AR', { maximumFractionDigits: 2, minimumFractionDigits: 2 });

let datos = {}, juego = 'quini6';

export function iniciarEstadisticas(d) {
  datos = d;
  $('juegos-est').innerHTML = Object.entries(JUEGOS).map(([k, j]) => `<button data-j="${k}">${j.nombre}</button>`).join('');
  $('juegos-est').onclick = e => { if (e.target.dataset.j) { juego = e.target.dataset.j; mostrar(); } };
  $('btn-pdf').onclick = exportarPdf;
  mostrar();
}

const chips = (lista, txt) => `<div class="chips">${lista.map(f => `<span><b>${dd(f.numero)}</b> ${txt(f)}</span>`).join('')}</div>`;
const n0 = v => Math.round(v).toLocaleString('es-AR');
// Celda de ganadores: número, "vac." (vacante) o "?" (sin dato).
const gan = v => (v === '0' || v === 'I' ? 'vac.' : /^\d+$/.test(v ?? '') ? n0(+v) : '?');
const tabla = (cab, filas) => `<div class="tabla"><table><thead><tr>${cab.map(c => `<th>${c}</th>`).join('')}</tr></thead><tbody>${filas.join('')}</tbody></table></div>`;

// Tablero con todos los números: más dorado = salió más veces (en el período cargado).
function mapaCalor(filas, J) {
  const tot = filas.map(f => f.total), min = Math.min(...tot), max = Math.max(...tot);
  const t = v => (max > min ? (v - min) / (max - min) : 0.5);
  return `<div class="calor${J.max - J.min + 1 === 25 ? ' c5' : ''}">${[...filas].sort((a, b) => a.numero - b.numero).map(f =>
    `<span class="${t(f.total) > 0.55 ? 'alto' : ''}" style="--p:${Math.round(8 + t(f.total) * 92)}%" title="${dd(f.numero)}: ${f.total} veces">${dd(f.numero)}</span>`).join('')}</div>
    <div class="leyenda-calor sutil">${min} veces <i></i> ${max} veces</div>`;
}

function mostrar() {
  document.querySelectorAll('#juegos-est button').forEach(b => b.classList.toggle('activa', b.dataset.j === juego));
  $('tab-estadisticas').dataset.juego = juego;
  const s = datos[juego] || [], J = JUEGOS[juego];
  if (!s.length) { $('estadisticas').innerHTML = '<p class="error">No hay datos cargados para este juego.</p>'; return; }
  const r = E.resumen(juego, s), fr = E.frecuencias(juego, s), pm = E.premiosMayores(juego, s), raras = E.jugadasRaras(juego, s);
  const porTotal = [...fr.filas].sort((a, b) => b.total - a.total || a.numero - b.numero);
  const porAtraso = [...fr.filas].sort((a, b) => b.atraso - a.atraso || a.numero - b.numero);
  const mods = J.modalidades;
  const niveles = E.ganadoresPorNivel(juego, s);
  // Columnas de "Ganadores por sorteo": una por modalidad (con sus niveles) + Pozo Extra.
  const colsSorteo = [
    ...mods.map(m => m.paga
      ? { cab: `${m.nombre} <span class="sutil">(${(m.pre ? m.paga : m.paga.slice(0, 1)).join('·')})</span>`,
          val: x => [gan(x[m.gan]), ...(m.pre ? m.paga.slice(1).map(k => gan(x[`${m.pre}_ganadores_${k}`])) : [])].join(' · ') }
      : m.pagaMaximo ? { cab: `${m.nombre} <span class="sutil">(pagó a)</span>`, val: x => (x[m.pagaMaximo] ? `${x[m.pagaMaximo]}: ${gan(x[m.gan])}` : '?') }
      : { cab: m.nombre, val: x => gan(x[m.gan]) }),
    ...(J.extra ? [{ cab: J.extra.nombre, val: x => gan(x[J.extra.gan]) }] : []),
  ];
  const ganadores = pm.flatMap(m => m.conGanador.map(g => ({ ...g, nombre: m.nombre }))).sort((a, b) => b.sorteo - a.sorteo);

  $('estadisticas').innerHTML = `
    <h2 class="titulo-pdf">${J.nombre}: estadísticas del ${fechaAR(r.desde)} al ${fechaAR(r.hasta)}</h2>
    <p class="sutil">${r.sorteos} sorteos · ${mods.length} modalidades · generado el ${new Date().toLocaleDateString('es-AR')}</p>

    <h3>Resumen</h3>
    <ul class="resumen">
      <li><b>Prueba de azar (chi-cuadrado):</b> ${r.azar ? 'los resultados son <b>compatibles con el azar</b>' : '<b>hay diferencias mayores a las esperables por azar</b>'}
        <span class="sutil">(χ² = ${p2(r.chi.x2)}, ${r.chi.gl} g.l., p = ${p2(r.chi.p)}). Un p alto significa que los números "calientes" y "fríos" son pura casualidad.</span></li>
      ${r.chiPlus ? `<li><b>Número Plus:</b> ${r.chiPlus.p >= 0.05 ? 'compatible con el azar' : 'diferencias mayores a las esperables'} <span class="sutil">(p = ${p2(r.chiPlus.p)})</span></li>` : ''}
      ${pm.map(m => `<li><b>${m.nombre}, premio mayor:</b> ${m.conGanador.length} con ganador, ${m.vacantes} vacantes (${pct(m.pctVacantes)} vacante)${m.sinDato ? `, ${m.sinDato} sin dato` : ''}</li>`).join('')}
      ${r.rekino15 != null ? `<li><b>Rekino:</b> ${r.rekino15} semanas con un único ganador de 15 aciertos; el resto se repartió entre los de 14.</li>` : ''}
      <li><b>Suma promedio de los números:</b> ${p2(r.sumaPromedio)}</li>
      <li><b>Jugadas raras:</b> ${raras.length} (detalle abajo)</li>
    </ul>

    <h3>Más salidos <span class="sutil">(todas las modalidades)</span></h3>
    ${chips(porTotal.slice(0, 5), f => `${f.total} veces`)}
    <h3>Menos salidos</h3>
    ${chips(porTotal.slice(-5).reverse(), f => `${f.total} veces`)}
    <h3>Más atrasados <span class="sutil">(sorteos sin salir en ${mods[0].nombre})</span></h3>
    ${chips(porAtraso.slice(0, 5), f => `${f.atraso} sorteos`)}
    <h3>Mapa de calor <span class="sutil">(veces que salió cada número)</span></h3>
    ${mapaCalor(fr.filas, J)}
    <p class="sutil">Promedio esperado: ${p2(fr.esperado)} apariciones por número. Que un número esté "caliente" o "atrasado" no cambia su probabilidad de salir.</p>

    <details open><summary>Ganadores del premio mayor (${ganadores.length})</summary>
    ${ganadores.length ? tabla(['Sorteo', 'Fecha', 'Modalidad', 'Ganadores', 'Pozo'], ganadores.map(g =>
      `<tr><td>${g.sorteo}</td><td>${fechaAR(g.fecha)}</td><td>${g.nombre}</td><td>${g.ganadores}</td><td>${pesos(g.pozo)}</td></tr>`)) : '<p>Ninguno en el período.</p>'}
    </details>

    <details open><summary>Ganadores por nivel <span class="sutil">(promedio del período)</span></summary>
    ${niveles.length ? tabla(['Modalidad', 'Aciertos', 'Sorteos con dato', 'Ganadores (prom.)', 'Premio c/u (prom.)', 'Premio c/u mín – máx'], niveles.map(n =>
      `<tr><td>${n.modalidad}</td><td>${n.nivel ?? '15 o 14'}</td><td>${n.con}</td><td>${n0(n.ganadores.prom)}</td>
       <td>${n.premio ? pesos(Math.round(n.premio.prom)) : '—'}</td><td>${n.premio ? `${pesos(n.premio.min)} – ${pesos(n.premio.max)}` : '—'}</td></tr>`))
      + '<p class="sutil">Premio por ganador, según las notas publicadas (algunos sorteos no tienen el dato). En Siempre Sale y Sale o Sale, el nivel es el que pagó ese sorteo.</p>'
      : '<p>Todavía no hay datos de ganadores por nivel para este juego.</p>'}
    </details>

    <details><summary>Ganadores por sorteo (${s.length})</summary>
    ${tabla(['Sorteo', 'Fecha', ...colsSorteo.map(c => c.cab)], s.map(x =>
      `<tr><td>${x.sorteo}</td><td>${fechaAR(x.fecha)}</td>${colsSorteo.map(c => `<td>${c.val(x)}</td>`).join('')}</tr>`))}
    <p class="sutil">Cantidad de ganadores por nivel de aciertos (entre paréntesis). vac. = vacante · ? = sin dato.</p>
    </details>

    <details><summary>Jugadas raras (${raras.length})</summary>
    ${tabla(['Sorteo', 'Fecha', 'Modalidad', 'Números', 'Motivo'], raras.map(x =>
      `<tr><td>${x.sorteo}</td><td>${fechaAR(x.fecha)}</td><td>${x.modalidad}</td><td>${x.numeros}</td><td class="izq">${x.motivos.join('; ')}</td></tr>`))}
    </details>

    <details><summary>Frecuencia de cada número</summary>
    ${tabla(['Nº', ...mods.map(m => m.nombre), 'Total', 'Desvío', 'Atraso', 'Ranking'], fr.filas.map(f =>
      `<tr><td><b>${dd(f.numero)}</b></td>${mods.map(m => `<td>${f.por[m.clave]}</td>`).join('')}<td><b>${f.total}</b></td>
       <td class="${f.desvio > 0 ? 'mas' : 'menos'}">${f.desvio > 0 ? '+' : ''}${f.desvio.toLocaleString('es-AR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}</td><td>${f.atraso}</td><td>${f.ranking}</td></tr>`))}
    </details>
    <p class="sutil">Fuente: data/${juego}.csv. Ante cualquier diferencia vale el extracto oficial.</p>`;
}

// Al imprimir (botón o menú del navegador): abre todas las secciones y pone un título con fecha,
// que el navegador usa como nombre sugerido del PDF. Al terminar, deja todo como estaba.
let antes = null;
window.addEventListener('beforeprint', () => {
  const detalles = [...document.querySelectorAll('#estadisticas details')];
  antes = { titulo: document.title, detalles, abiertos: detalles.map(d => d.open) };
  detalles.forEach(d => { d.open = true; });
  document.title = `Loter - ${JUEGOS[juego].nombre} - estadisticas ${new Date().toISOString().slice(0, 10)}`;
});
window.addEventListener('afterprint', () => {
  if (!antes) return;
  antes.detalles.forEach((d, i) => { d.open = antes.abiertos[i]; });
  document.title = antes.titulo;
  antes = null;
});

function exportarPdf() {
  document.querySelector('nav [data-tab="estadisticas"]').click(); // por si se llama desde otra pestaña
  window.print();
}
