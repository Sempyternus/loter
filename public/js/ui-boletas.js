// Pantalla "Mis boletas": elegir números, modalidades y sorteo; mostrar resultado e historial.
import { JUEGOS } from './reglas.js';
import { controlar } from './control.js';
import * as historial from './historial.js';

const $ = id => document.getElementById(id);
const dd = n => String(n).padStart(2, '0');
const fechaAR = f => f.split('-').reverse().join('/');
const clase = p => (p === true ? 'gana' : p === null ? 'posible' : '');

let datos = {}, juego = 'quini6', plus = null;
const elegidos = new Set();

export function iniciarBoletas(d, errores) {
  datos = d;
  $('juegos').innerHTML = Object.entries(JUEGOS).map(([k, j]) => `<button data-j="${k}">${j.nombre}</button>`).join('');
  $('juegos').onclick = e => e.target.dataset.j && cambiarJuego(e.target.dataset.j);
  $('grilla').onclick = e => e.target.dataset.n && alternar(Number(e.target.dataset.n));
  $('grilla-plus').onclick = e => {
    if (!e.target.dataset.n) return;
    const n = Number(e.target.dataset.n);
    plus = plus === n ? null : n;
    pintar();
  };
  // Tocar una bolilla de la boleta la saca (o borra el Plus).
  $('mi-jugada').onclick = e => {
    if (e.target.dataset.n) alternar(Number(e.target.dataset.n));
    else if (e.target.dataset.p !== undefined) { plus = null; pintar(); }
  };
  $('btn-limpiar').onclick = () => { elegidos.clear(); plus = null; pintar(); $('resultado').innerHTML = ''; };
  $('btn-controlar').onclick = ejecutar;
  $('historial').onclick = clicHistorial;
  $('resultado').onclick = e => {
    const tr = e.target.closest('tr[data-s]');
    if (tr) { $('sorteo').value = tr.dataset.s; ejecutar(); }
  };
  cambiarJuego(juego);
  if (errores.length) $('resultado').innerHTML = `<p class="error">${errores.join('<br>')}</p>`;
}

const botones = (min, max, fmt) => Array.from({ length: max - min + 1 }, (_, i) => `<button data-n="${min + i}">${fmt(min + i)}</button>`).join('');

function cambiarJuego(k) {
  juego = k; elegidos.clear(); plus = null;
  const J = JUEGOS[k], s = datos[k];
  document.querySelectorAll('#juegos button').forEach(b => b.classList.toggle('activa', b.dataset.j === k));
  $('tab-boletas').dataset.juego = k; // color de acento del juego (css)
  const carton = k === 'telekino';
  $('boleta-titulo').textContent = carton ? 'Tu cartón' : 'Tu jugada';
  $('titulo-grilla').textContent = carton ? `Marcá los ${J.cantidad} números de tu cartón` : `Elegí tus ${J.cantidad} números`;
  $('grilla').classList.toggle('carton', carton);
  $('grilla').innerHTML = botones(J.min, J.max, dd);
  $('plus-box').hidden = !J.plus;
  if (J.plus) $('grilla-plus').innerHTML = botones(J.plus.min, J.plus.max, String);
  $('modalidades').innerHTML = J.fijas
    ? `<p class="sutil">Tu apuesta incluye siempre las ${J.modalidades.length}: ${J.modalidades.map(m => m.nombre).join(', ')}.</p>`
    : gruposModalidades(J).map(g => `<label><input type="checkbox" value="${g.map(m => m.clave).join(',')}" checked> ${g.map(m => m.nombre).join(' + ')}</label>`).join('');
  $('sorteo').innerHTML = s.map(x => `<option value="${x.sorteo}">N° ${x.sorteo} – ${fechaAR(x.fecha)}</option>`).join('')
    + (s.length ? `<option value="todos">Todos los sorteos cargados (${s.length})</option>` : '');
  $('info-datos').textContent = s.length
    ? `${s.length} sorteos cargados, hasta el N° ${s[0].sorteo} del ${fechaAR(s[0].fecha)}.`
    : 'No hay datos cargados para este juego.';
  const prox = proximoSorteo(J, s[0]?.fecha);
  $('proximo').textContent = prox ? `● Próximo sorteo: ${prox}` : '';
  $('resultado').innerHTML = '';
  pintar();
  mostrarHistorial();
}

// Carga una jugada desde otra pantalla (ej. el generador) y muestra "Mis boletas".
export function cargarJugada(k, numeros, p = null) {
  cambiarJuego(k);
  numeros.forEach(n => elegidos.add(n));
  plus = p;
  pintar();
  document.querySelector('nav [data-tab="boletas"]').click();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

// Modalidades que se juegan juntas (J.juntas) van en una sola casilla: [[mod, mod], [mod], ...]
function gruposModalidades(J) {
  const usadas = new Set(), grupos = [];
  for (const m of J.modalidades) {
    if (usadas.has(m.clave)) continue;
    const claves = J.juntas?.find(g => g.includes(m.clave)) ?? [m.clave];
    claves.forEach(c => usadas.add(c));
    grupos.push(claves.map(c => J.modalidades.find(x => x.clave === c)));
  }
  return grupos;
}

// Próximo día de sorteo (J.dias) posterior al último sorteo cargado: "hoy", "mañana" o "miércoles 23/12".
const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
export function proximoSorteo(J, ultimo, hoy = new Date()) {
  if (!J.dias) return '';
  const d = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate());
  for (let i = 0; i < 8; i++, d.setDate(d.getDate() + 1)) {
    const iso = `${d.getFullYear()}-${dd(d.getMonth() + 1)}-${dd(d.getDate())}`;
    if (!J.dias.includes(d.getDay()) || (ultimo && iso <= ultimo)) continue;
    return i === 0 ? 'hoy' : i === 1 ? 'mañana' : `${DIAS[d.getDay()]} ${dd(d.getDate())}/${dd(d.getMonth() + 1)}`;
  }
  return '';
}

function alternar(n) {
  if (elegidos.has(n)) elegidos.delete(n);
  else if (elegidos.size < JUEGOS[juego].cantidad) elegidos.add(n);
  pintar();
}

function pintar() {
  const cant = JUEGOS[juego].cantidad;
  $('grilla').querySelectorAll('button').forEach(b => b.classList.toggle('sel', elegidos.has(Number(b.dataset.n))));
  $('grilla-plus').querySelectorAll('button').forEach(b => b.classList.toggle('sel', plus === Number(b.dataset.n)));
  $('contador').textContent = `${elegidos.size} de ${cant}`;
  // La boleta: bolillas elegidas (ordenadas) + lugares vacíos + el Plus si el juego lo tiene.
  const nums = [...elegidos].sort((a, b) => a - b);
  $('mi-jugada').innerHTML = nums.map(n => `<span class="bola" data-n="${n}" title="Tocá para sacarlo">${dd(n)}</span>`).join('')
    + '<span></span>'.repeat(cant - nums.length)
    + (JUEGOS[juego].plus ? (plus != null ? `<span class="bola plus" data-p="" title="Número Plus">${plus}</span>` : '<span title="Número Plus">+</span>') : '');
  $('btn-controlar').disabled = elegidos.size !== cant || !datos[juego].length;
}

function ejecutar() {
  const modalidades = JUEGOS[juego].fijas ? JUEGOS[juego].modalidades.map(m => m.clave)
    : [...$('modalidades').querySelectorAll('input:checked')].flatMap(i => i.value.split(','));
  if (!modalidades.length) { $('resultado').innerHTML = '<p class="error">Marcá al menos una modalidad.</p>'; return; }
  const jugada = { numeros: [...elegidos].sort((a, b) => a - b), plus };
  const v = $('sorteo').value;
  const lista = v === 'todos' ? datos[juego] : datos[juego].filter(s => s.sorteo === Number(v));
  const res = lista.map(s => controlar(juego, jugada, s, modalidades));
  $('resultado').innerHTML = v === 'todos' ? htmlResumen(res) : htmlDetalle(res[0]);
  historial.guardar({ juego, numeros: jugada.numeros, plus, modalidades });
  mostrarHistorial();
  $('resultado').scrollIntoView({ behavior: 'smooth', block: 'start' });
}

// Detalle de un sorteo: las bolillas "caen" una por una (--d = demora) y al final aparece el veredicto.
// Sin premio el mensaje es sobrio, a propósito (nada de "¡casi!"): juego responsable.
const CONFETI = ['#f6c453', '#3ddc97', '#b49cff', '#ff9f5a', '#ffffff'];
function htmlDetalle(r) {
  const total = r.resultados.reduce((t, m) => t + m.sorteados.length, 0);
  const paso = Math.round(Math.min(110, 1800 / total));
  let k = 0;
  const modalidades = r.resultados.map(m => `<div class="modalidad ${clase(m.premio)}">
      <div class="titulo"><span>${m.nombre}</span><span>${m.aciertos.length} acierto${m.aciertos.length === 1 ? '' : 's'}</span></div>
      <div class="bolillas">${m.sorteados.map(n => `<span class="${m.aciertos.includes(n) ? 'hit' : ''}${m.clave === 'plus' ? ' plus' : ''}" style="--d:${k++ * paso}ms">${m.clave === 'plus' ? n : dd(n)}</span>`).join('')}</div>
      ${m.nota ? `<div class="sutil nota">${m.nota}</div>` : ''}
      ${m.ganadores ? `<div class="sutil">Ganadores del sorteo · ${m.ganadores}</div>` : ''}</div>`).join('');
  const fin = k * paso + 300;
  const titulo = r.gano ? '¡Tu boleta tiene premio!' : r.posible ? 'Posible premio: revisá el detalle' : 'Esta vez no hubo premio';
  const confeti = r.gano ? `<span class="confeti" aria-hidden="true">${Array.from({ length: 16 }, (_, i) =>
    `<i style="--x:${(i * 37) % 100}%;--c:${CONFETI[i % CONFETI.length]};--d:${fin + (i % 6) * 90}ms"></i>`).join('')}</span>` : '';
  return `<div class="revelar"><div class="veredicto ${r.gano ? 'gana' : r.posible ? 'posible' : ''}" style="--d:${fin}ms">${confeti}
      <b>${titulo}</b>Sorteo N° ${r.sorteo} del ${fechaAR(r.fecha)}</div>${modalidades}</div>`;
}

function htmlResumen(lista) {
  const conPremio = lista.filter(r => r.gano).length;
  const cab = lista[0].resultados.map(m => `<th>${m.nombre}</th>`).join('');
  const filas = lista.map(r => `<tr data-s="${r.sorteo}"><td>${r.sorteo}</td><td>${fechaAR(r.fecha)}</td>${r.resultados
    .map(m => `<td class="${clase(m.premio)}" title="${m.nota}">${m.aciertos.length}</td>`).join('')}</tr>`).join('');
  return `<div class="veredicto ${conPremio ? 'gana' : ''}">Con esta jugada hubo premio en ${conPremio} de ${lista.length} sorteos.</div>
    <p class="sutil">Números = aciertos. Verde: premio. Naranja: posible premio (tocá un sorteo para ver el detalle).</p>
    <div class="tabla"><table><thead><tr><th>Sorteo</th><th>Fecha</th>${cab}</tr></thead><tbody>${filas}</tbody></table></div>`;
}

function mostrarHistorial() {
  const items = historial.listar(juego);
  $('historial').innerHTML = items.length
    ? items.map(b => `<li><span class="nums mini">${b.numeros.map(n => `<i>${dd(n)}</i>`).join('')}${b.plus != null ? `<i class="plus">${b.plus}</i>` : ''}</span>
      <button data-cargar="${b.id}">Cargar</button><button data-borrar="${b.id}" aria-label="Borrar">✕</button></li>`).join('')
    : '<li class="sutil">Todavía no controlaste boletas de este juego.</li>';
}

function clicHistorial(e) {
  const { cargar, borrar } = e.target.dataset;
  if (borrar) { historial.borrar(borrar); return mostrarHistorial(); }
  const b = cargar && historial.listar(juego).find(x => x.id === cargar);
  if (!b) return;
  elegidos.clear(); b.numeros.forEach(n => elegidos.add(n)); plus = b.plus ?? null;
  $('modalidades').querySelectorAll('input').forEach(i => { i.checked = i.value.split(',').every(c => b.modalidades.includes(c)); });
  pintar();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}
