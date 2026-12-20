// Pantalla "Combinaciones": genera jugadas "con criterio" para Quini 6 y Loto Plus.
import { JUEGOS } from './reglas.js';
import { generar, CRITERIO } from './generador.js';
import { frecuencias } from './estadisticas.js';
import { cargarJugada } from './ui-boletas.js';

const $ = id => document.getElementById(id);
const dd = n => String(n).padStart(2, '0');
const CALIENTES = 8; // los N números más salidos del juego, para la opción "incluir calientes"

let datos = {}, juego = 'quini6', ultimas = [];

export function iniciarCombinaciones(d) {
  datos = d;
  $('juegos-comb').innerHTML = ['quini6', 'lotoplus', 'telekino'].map(k => `<button data-j="${k}">${JUEGOS[k].nombre}</button>`).join('');
  $('juegos-comb').onclick = e => { if (e.target.dataset.j) { juego = e.target.dataset.j; ultimas = []; mostrar(); } };
  $('btn-generar').onclick = () => {
    try {
      ultimas = generar({ cantidad: Number($('cant-comb').value), calientes: $('chk-calientes').checked ? calientes() : null, plus: !!JUEGOS[juego].plus });
    } catch (e) { ultimas = []; $('combinaciones').innerHTML = `<p class="error">${e.message}</p>`; return; }
    mostrar();
  };
  $('combinaciones').onclick = e => {
    const i = e.target.dataset.usar;
    if (i !== undefined) cargarJugada(juego, ultimas[i].numeros, ultimas[i].plus);
  };
  $('criterio').innerHTML = `
    <li>Al menos ${CRITERIO.minMayores} números mayores a ${CRITERIO.mayoresA} (mucha gente juega fechas: 1 a 31).</li>
    <li>${CRITERIO.pares} pares y ${6 - CRITERIO.pares} impares.</li>
    <li>Suma de los 6 números entre ${CRITERIO.suma[0]} y ${CRITERIO.suma[1]}.</li>
    <li>Sin números consecutivos (las secuencias son muy jugadas).</li>
    <li>Opcional: ${CRITERIO.calientes} de los ${CALIENTES} números más salidos del último año.</li>`;
  mostrar();
}

function calientes() {
  return frecuencias(juego, datos[juego]).filas.sort((a, b) => b.total - a.total || a.numero - b.numero).slice(0, CALIENTES).map(f => f.numero);
}

function mostrar() {
  document.querySelectorAll('#juegos-comb button').forEach(b => b.classList.toggle('activa', b.dataset.j === juego));
  $('tab-combinaciones').dataset.juego = juego;
  const telekino = juego === 'telekino';
  $('form-comb').hidden = telekino;
  if (telekino) {
    $('combinaciones').innerHTML = '<p>En el Telekino no se eligen números: cada cartón ya viene con 15 números impresos al azar. Todos los cartones tienen la misma probabilidad (1 en 3.268.760).</p>';
    return;
  }
  const hot = datos[juego]?.length ? calientes() : [];
  $('info-calientes').textContent = hot.length ? `Calientes de ${JUEGOS[juego].nombre}: ${hot.map(dd).join(' ')}` : '';
  $('combinaciones').innerHTML = ultimas.map((c, i) => `<div class="modalidad">
      <div class="bolillas">${c.numeros.map(n => `<span class="${hot.includes(n) ? 'hit' : ''}">${dd(n)}</span>`).join('')}${c.plus != null ? `<span class="plus">Plus ${c.plus}</span>` : ''}</div>
      <div class="fila-comb"><span class="sutil">Suma ${c.suma}</span><button data-usar="${i}" class="secundario">Usar en Mis boletas</button></div>
    </div>`).join('') + (ultimas.some(c => c.numeros.some(n => hot.includes(n))) ? '<p class="sutil">En dorado: números calientes.</p>' : '');
}
