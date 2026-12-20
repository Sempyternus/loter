// Arranque: pestañas, carga de datos y botón "Actualizar estadísticas".
import { cargarJuego } from './datos.js';
import { iniciarBoletas } from './ui-boletas.js';
import { iniciarEstadisticas } from './ui-estadisticas.js';
import { iniciarCombinaciones } from './ui-combinaciones.js';

const pestañas = document.querySelectorAll('nav button');
pestañas.forEach(b => b.onclick = () => {
  pestañas.forEach(x => x.classList.toggle('activa', x === b));
  document.querySelectorAll('main > section').forEach(s => s.hidden = s.id !== 'tab-' + b.dataset.tab);
});

// Abrir directo una pestaña con la dirección: .../#estadisticas
document.querySelector(`nav [data-tab="${location.hash.slice(1)}"]`)?.click();

const JUEGOS = { quini6: 'Quini 6', lotoplus: 'Loto Plus', telekino: 'Telekino' };

let datos = {};
async function cargarTodo() {
  const claves = Object.keys(JUEGOS);
  const cargas = await Promise.allSettled(claves.map(cargarJuego));
  datos = Object.fromEntries(claves.map((j, i) => [j, cargas[i].value ?? []]));
  iniciarBoletas(datos, cargas.filter(c => c.status === 'rejected').map(c => c.reason.message));
  iniciarEstadisticas(datos);
  iniciarCombinaciones(datos);
}
await cargarTodo();

// App instalable y con los últimos datos sin conexión (public/sw.js).
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});

// Versión publicada (sitio estático, sin servidor propio): los datos se actualizan solos después de cada
// sorteo; el botón solo vuelve a leerlos y muestra hasta qué sorteo hay.
const fechaAR = f => f.split('-').reverse().join('/');
async function recargarPublicado() {
  const antes = Object.fromEntries(Object.entries(datos).map(([j, s]) => [j, s[0]?.sorteo]));
  await cargarTodo();
  return `<ul class="informe">${Object.entries(JUEGOS).map(([j, nombre]) => {
    const u = datos[j][0];
    if (!u) return `<li class="error"><b>${nombre}:</b> no se pudieron leer los datos</li>`;
    return `<li><b>${nombre}:</b> ${u.sorteo !== antes[j] ? 'hay sorteos nuevos · ' : ''}último cargado N° ${u.sorteo} del ${fechaAR(u.fecha)}</li>`;
  }).join('')}</ul><p class="sutil">Los datos se actualizan solos después de cada sorteo.</p>`;
}

// Informe de la actualización: un renglón por juego, con avisos si algo no se pudo leer.
function informe(j) {
  const n = j.nuevos.length;
  let txt = !j.ok ? 'error' : n ? `${n} sorteo${n > 1 ? 's' : ''} nuevo${n > 1 ? 's' : ''} (${j.nuevos.join(', ')})` : 'sin sorteos nuevos';
  if (j.completados.length) txt += ` · ganadores completados: ${j.completados.join(', ')}`;
  const avisos = j.avisos.map(a => `<li>${a.replace(/</g, '&lt;')}</li>`).join('');
  return `<li class="${j.ok ? '' : 'error'}"><b>${JUEGOS[j.juego]}:</b> ${txt}${avisos ? `<ul class="sutil">${avisos}</ul>` : ''}</li>`;
}

const boton = document.getElementById('btn-actualizar');
boton.onclick = async () => {
  const estado = document.getElementById('estado-actualizar');
  boton.disabled = true;
  estado.innerHTML = 'Buscando sorteos nuevos… (puede tardar hasta un minuto)';
  try {
    const resp = await fetch('api/actualizar', { method: 'POST' });
    // Sin API (sitio publicado): 404/405 o una página que no es JSON.
    if (resp.status === 404 || resp.status === 405 || !resp.headers.get('content-type')?.includes('json')) {
      estado.innerHTML = await recargarPublicado();
      return;
    }
    const r = await resp.json();
    if (!r.ok) throw new Error(r.mensaje);
    estado.innerHTML = `<ul class="informe">${r.juegos.map(informe).join('')}</ul>`;
    if (r.juegos.some(j => j.nuevos.length || j.completados.length)) await cargarTodo();
  } catch (e) {
    const sinRed = e instanceof TypeError; // fetch sin conexión
    estado.innerHTML = `<span class="error">No se pudo actualizar: ${sinRed ? 'revisá la conexión a internet.' : e.message}</span>`;
  } finally {
    boton.disabled = false;
  }
};
