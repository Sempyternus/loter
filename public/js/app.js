// Arranque: pestañas, carga de datos y botón "Actualizar estadísticas".
import { cargarJuego } from './datos.js';
import { iniciarBoletas } from './ui-boletas.js';
import { iniciarEstadisticas } from './ui-estadisticas.js';
import { iniciarCombinaciones } from './ui-combinaciones.js';
import { proximoIntento, faltaResultado, cuandoTexto, ESPERA_MIN, REINTENTO_MIN } from './agenda.js';

const pestañas = document.querySelectorAll('nav button');
pestañas.forEach(b => b.onclick = () => {
  pestañas.forEach(x => x.classList.toggle('activa', x === b));
  document.querySelectorAll('main > section').forEach(s => s.hidden = s.id !== 'tab-' + b.dataset.tab);
});

// Abrir directo una pestaña con la dirección: .../#estadisticas
document.querySelector(`nav [data-tab="${location.hash.slice(1)}"]`)?.click();

const JUEGOS = { quini6: 'Quini 6', lotoplus: 'Loto Plus', telekino: 'Telekino' };

let datos = {};
// Si un juego no se pudo leer, se conservan los datos que ya había (una falla momentánea no vacía la pantalla).
// Devuelve los nombres de los juegos que fallaron.
async function cargarTodo() {
  const claves = Object.keys(JUEGOS);
  const cargas = await Promise.allSettled(claves.map(cargarJuego));
  datos = Object.fromEntries(claves.map((j, i) => [j, cargas[i].value ?? datos[j] ?? []]));
  iniciarBoletas(datos, cargas.filter(c => c.status === 'rejected').map(c => c.reason.message));
  iniciarEstadisticas(datos);
  iniciarCombinaciones(datos);
  return claves.filter((j, i) => cargas[i].status === 'rejected').map(j => JUEGOS[j]);
}
await cargarTodo();

// App instalable y con los últimos datos sin conexión (public/sw.js).
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});

// Versión publicada (sitio estático, sin servidor propio): los datos se actualizan solos después de cada
// sorteo; el botón solo vuelve a leerlos y muestra hasta qué sorteo hay.
const fechaAR = f => f.split('-').reverse().join('/');
let fallosCarga = [];
async function recargarPublicado() {
  const antes = Object.fromEntries(Object.entries(datos).map(([j, s]) => [j, s[0]?.sorteo]));
  fallosCarga = await cargarTodo();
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

// Busca sorteos nuevos: con el servidor de esta PC los descarga de las loterías; en el sitio publicado
// vuelve a leer los datos que deja la tarea de GitHub. Devuelve el informe en HTML y si hubo novedades.
// juegos: solo esos (búsqueda automática); null = los tres. Devuelve { html, nuevos, errores }.
let buscando = null;
function buscar(juegos = null) {
  buscando ??= (async () => {
    const antes = Object.fromEntries(Object.entries(datos).map(([j, s]) => [j, s[0]?.sorteo]));
    const resp = await fetch(`api/actualizar${juegos ? `?juegos=${juegos.join(',')}` : ''}`, { method: 'POST' });
    let html, errores = [];
    // Sin API (sitio publicado): 404/405 o una página que no es JSON.
    if (resp.status === 404 || resp.status === 405 || !resp.headers.get('content-type')?.includes('json')) {
      html = await recargarPublicado();
      errores = fallosCarga.map(n => `${n}: no se pudieron leer los datos`);
    } else {
      const r = await resp.json();
      if (!r.ok) throw new Error(r.mensaje);
      html = `<ul class="informe">${r.juegos.map(informe).join('')}</ul>`;
      errores = r.juegos.filter(j => !j.ok).map(j => `${JUEGOS[j.juego]}: ${j.avisos[0] ?? 'error'}`);
      if (r.juegos.some(j => j.nuevos.length || j.completados.length)) await cargarTodo();
    }
    const nuevos = Object.keys(JUEGOS).filter(j => datos[j][0] && antes[j] !== undefined && datos[j][0].sorteo !== antes[j]);
    return { html, nuevos, errores };
  })().finally(() => { buscando = null; });
  return buscando;
}

const boton = document.getElementById('btn-actualizar');
boton.onclick = async () => {
  const estado = document.getElementById('estado-actualizar');
  boton.disabled = true;
  estado.innerHTML = 'Buscando sorteos nuevos… (puede tardar hasta un minuto)';
  try {
    const r = await buscar();
    estado.innerHTML = r.html;
    if (r.nuevos.length) avisarNuevos(r.nuevos);
    anotarIntento(r.errores);
    programar();
  } catch (e) {
    const sinRed = e instanceof TypeError; // fetch sin conexión
    estado.innerHTML = `<span class="error">No se pudo actualizar: ${sinRed ? 'revisá la conexión a internet.' : e.message}</span>`;
  } finally {
    boton.disabled = false;
  }
};

// --- Actualización automática (mientras la app está abierta) ---
// Según los días y la hora de cada sorteo (agenda.js): empieza a buscar ESPERA_MIN minutos después de la hora
// del sorteo y reintenta cada REINTENTO_MIN mientras falte, hasta VENTANA_H horas después. Se puede apagar.
const CLAVE_AUTO = 'loter.auto.v1';
const casilla = document.getElementById('auto-activo');
const estadoAuto = document.getElementById('estado-auto');
const leerAuto = () => { try { return localStorage.getItem(CLAVE_AUTO) !== '0'; } catch { return true; } };
casilla.checked = leerAuto();
casilla.onchange = () => {
  try { localStorage.setItem(CLAVE_AUTO, casilla.checked ? '1' : '0'); } catch { /* sin almacenamiento: vale para esta visita */ }
  programar();
};

// Con el servidor de esta PC la búsqueda la hace la app (solo los juegos con sorteo pendiente); en el sitio
// publicado la hace la tarea de GitHub y la app solo vuelve a leer los datos (recién leídos al abrir).
// El último intento queda anotado en el dispositivo: recargar la página o tener dos pestañas no multiplica búsquedas.
const local = await fetch('api/estado').then(r => r.ok && !!r.headers.get('content-type')?.includes('json')).catch(() => false);
const CLAVE_ULTIMO = 'loter.auto.ultimo';
const leerUltimo = () => { try { return Number(localStorage.getItem(CLAVE_ULTIMO)) || 0; } catch { return 0; } };
let fallos = 0, errorTxt = '';
// Anota la hora del intento; con `errores` (al terminar) actualiza también la cuenta de fallos seguidos.
function anotarIntento(errores) {
  try { localStorage.setItem(CLAVE_ULTIMO, String(Date.now())); } catch { /* sin almacenamiento */ }
  if (!errores) return;
  fallos = errores.length ? fallos + 1 : 0;
  errorTxt = errores.length ? `Último intento con problemas: ${errores.join(' · ')}.` : '';
}
if (!local) { try { localStorage.setItem(CLAVE_ULTIMO, String(Math.max(leerUltimo(), Date.now()))); } catch { /* */ } }
// Después de fallar, se espera más (10, 20 y después 30 min) para no insistir contra una página caída.
const pausa = () => REINTENTO_MIN * Math.min(1 + fallos, 3) * 60e3;
const HORA_AR = new Date().getTimezoneOffset() === 180 ? '' : ' (hora de Argentina)';
let reloj = null;

function avisarNuevos(juegos) {
  const caja = document.getElementById('aviso-auto');
  const txt = juegos.map(j => `${JUEGOS[j]} N° ${datos[j][0].sorteo}`).join(', ');
  caja.innerHTML = `<span>Llegaron resultados nuevos: <b>${txt}</b>.</span><button type="button">Cerrar</button>`;
  caja.querySelector('button').onclick = () => { caja.hidden = true; };
  caja.hidden = false;
}

const ultimosCargados = () => Object.fromEntries(Object.keys(JUEGOS).map(j => [j, datos[j][0]?.fecha]));

// Plan: { cuando, juegos }. En el sitio publicado, si algún juego quedó atrasado (por ejemplo, la tarea de GitHub
// se demoró y pasó la ventana), se vuelve a leer una vez por hora: es liviano.
function plan() {
  const p = proximoIntento(ultimosCargados());
  if (!p) return null;
  let cuando = Math.max(p.cuando, leerUltimo() + pausa());
  const atrasados = local ? [] : Object.entries(ultimosCargados()).filter(([j, u]) => u && faltaResultado(j, u)).map(([j]) => j);
  if (atrasados.length && p.cuando > Date.now()) {
    const horario = leerUltimo() + 60 * 60e3;
    if (horario < cuando) return { cuando: horario, juegos: atrasados, ya: horario <= Date.now() };
  }
  return { cuando, juegos: p.juegos, ya: p.cuando <= Date.now() };
}

function programar() {
  clearTimeout(reloj);
  if (!casilla.checked) { estadoAuto.textContent = 'Búsqueda automática apagada.'; return; }
  const p = plan();
  if (!p) { estadoAuto.textContent = ''; return; }
  const nombres = p.juegos.map(j => JUEGOS[j]).join(' y ');
  estadoAuto.textContent = (p.ya
    ? `Esperando el resultado de ${nombres}: próxima búsqueda ${cuandoTexto(p.cuando)}${HORA_AR}.`
    : `Próxima búsqueda automática: ${nombres}, ${cuandoTexto(p.cuando)}${HORA_AR} (${ESPERA_MIN} min después del sorteo).`)
    + (errorTxt ? ` ${errorTxt}` : '');
  // Los relojes largos se recalculan cada 6 horas (y al volver a la app: el teléfono pausa los relojes).
  reloj = setTimeout(intentoAutomatico, Math.min(Math.max(p.cuando - Date.now(), 0), 6 * 3600e3));
}

async function intentoAutomatico() {
  const p = plan();
  if (!casilla.checked || !p || p.cuando > Date.now()) return programar();
  anotarIntento(); // antes de buscar: otra pestaña o una recarga no repite mientras tanto
  estadoAuto.textContent = `Buscando el resultado de ${p.juegos.map(j => JUEGOS[j]).join(' y ')}…`;
  try {
    const r = await buscar(local ? p.juegos : null);
    if (r.nuevos.length) avisarNuevos(r.nuevos);
    anotarIntento(r.errores);
  } catch (e) {
    anotarIntento([e instanceof TypeError ? 'sin conexión' : e.message]);
  }
  programar();
}

document.addEventListener('visibilitychange', () => { if (!document.hidden) intentoAutomatico(); });
programar();
