// Agenda de sorteos: cuándo debería haber un resultado nuevo de cada juego (hora argentina, UTC-3).
// La usan la app (actualización automática mientras está abierta) y la tarea de GitHub (cli.js --si-corresponde).
// Lógica pura: sin red ni pantalla. Días y hora de cada juego: reglas.js.
import { JUEGOS } from './reglas.js';

export const ESPERA_MIN = 30;    // "x minutos": se empieza a buscar 30 min después de la hora del sorteo
export const REINTENTO_MIN = 10; // mientras falte el resultado, se vuelve a buscar cada 10 min
export const VENTANA_H = 6;      // la app deja de buscar sola 6 horas después de la hora del sorteo
const ART = -3 * 3600e3;         // Argentina: UTC-3, sin horario de verano
const DIA = 864e5;

// Sorteos programados después de `ultimo` ('yyyy-mm-dd') hasta `limite` (ms) y el primero posterior, en orden.
// Cada uno: { fecha: 'yyyy-mm-dd', sorteo: ms de la hora del sorteo, desde: ms en que se empieza a buscar, hasta }.
// Si `ultimo` es muy viejo solo se miran las últimas 2 semanas (alcanza para saber qué buscar ahora).
// Fecha ilegible: devuelve null (nunca un ciclo sin fin).
export function sorteosDespues(juego, ultimo, limite, { espera = ESPERA_MIN } = {}) {
  const J = JUEGOS[juego];
  const x = /^(\d{4})-(\d{2})-(\d{2})$/.exec(ultimo ?? '');
  const base = x ? Date.UTC(+x[1], +x[2] - 1, +x[3]) : NaN;
  if (!Number.isFinite(base) || !Number.isFinite(limite)) return null;
  const [h, mi] = J.hora.split(':').map(Number);
  const hoy = Math.floor((limite + ART) / DIA) * DIA; // medianoche (fecha argentina) del límite
  const lista = [];
  for (let dia = Math.max(base + DIA, hoy - 14 * DIA); dia <= hoy + 8 * DIA; dia += DIA) {
    if (!J.dias.includes(new Date(dia).getUTCDay())) continue;
    const sorteo = dia + (h * 60 + mi) * 60e3 - ART;
    lista.push({ fecha: new Date(dia).toISOString().slice(0, 10), sorteo, desde: sorteo + espera * 60e3, hasta: sorteo + VENTANA_H * 3600e3 });
    if (sorteo > limite) break; // ya está el primero posterior
  }
  return lista;
}

// ¿Ya debería estar publicado algún sorteo posterior a `ultimo`? Sin límite de ventana (para "atrasado").
// Fecha ilegible: true (que se busque y el error aparezca al validar).
export function faltaResultado(juego, ultimo, ahora = Date.now(), opciones) {
  const lista = sorteosDespues(juego, ultimo, ahora, opciones);
  return lista ? lista.some(s => s.desde <= ahora) : true;
}

// Qué hacer con un juego ahora: 'buscar' (el último sorteo que ya se jugó falta y está dentro de la ventana)
// o 'esperar' (hasta `cuando`: el próximo sorteo + la espera). null si la fecha es ilegible.
export function estado(juego, ultimo, ahora = Date.now(), opciones) {
  const lista = sorteosDespues(juego, ultimo, ahora, opciones);
  if (!lista?.length) return null;
  const jugado = lista.filter(s => s.desde <= ahora).at(-1);
  if (jugado && ahora <= jugado.hasta) return { accion: 'buscar', ...jugado };
  const proximo = lista.find(s => s.desde > ahora);
  return proximo ? { accion: 'esperar', cuando: proximo.desde, ...proximo } : null;
}

// Tarea de GitHub en las noches de sorteo: ¿hay que buscar este juego ahora? (falta un sorteo dentro de su ventana)
export const buscarAhora = (juego, ultimo, ahora = Date.now(), opciones) => estado(juego, ultimo, ahora, opciones)?.accion === 'buscar';

// ¿`ahora` está dentro de la ventana de búsqueda del sorteo del día `fecha`? (para reintentar ganadores esa noche)
export function enVentana(juego, fecha, ahora = Date.now(), { espera = ESPERA_MIN } = {}) {
  const x = /^(\d{4})-(\d{2})-(\d{2})$/.exec(fecha ?? '');
  if (!x) return false;
  const [h, mi] = JUEGOS[juego].hora.split(':').map(Number);
  const sorteo = Date.UTC(+x[1], +x[2] - 1, +x[3]) + (h * 60 + mi) * 60e3 - ART;
  return ahora >= sorteo + espera * 60e3 && ahora <= sorteo + VENTANA_H * 3600e3;
}

// Próximo intento automático para la app. `ultimos`: { juego: 'yyyy-mm-dd' del último sorteo cargado }.
// Devuelve { cuando: ms, juegos: [...] }: si `cuando` <= ahora hay que buscar ya; null si no hay datos.
export function proximoIntento(ultimos, ahora = Date.now(), opciones) {
  const est = Object.entries(ultimos).filter(([, u]) => u).map(([juego, u]) => ({ juego, e: estado(juego, u, ahora, opciones) }))
    .filter(x => x.e).map(({ juego, e }) => ({ juego, ...e }));
  if (!est.length) return null;
  const ya = est.filter(e => e.accion === 'buscar');
  if (ya.length) return { cuando: ahora, juegos: ya.map(e => e.juego) };
  const cuando = Math.min(...est.map(e => e.cuando));
  return { cuando, juegos: est.filter(e => e.cuando === cuando).map(e => e.juego) };
}

// "hoy 21:45", "mañana 16:30" o "miércoles 23/12 21:45" (hora argentina).
const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
export function cuandoTexto(ms, ahora = Date.now()) {
  const a = new Date(ms + ART), h = new Date(ahora + ART);
  const dd = n => String(n).padStart(2, '0');
  const dias = Math.round((Date.UTC(a.getUTCFullYear(), a.getUTCMonth(), a.getUTCDate()) - Date.UTC(h.getUTCFullYear(), h.getUTCMonth(), h.getUTCDate())) / DIA);
  const hora = `${dd(a.getUTCHours())}:${dd(a.getUTCMinutes())}`;
  return `${dias === 0 ? 'hoy' : dias === 1 ? 'mañana' : `${DIAS[a.getUTCDay()]} ${dd(a.getUTCDate())}/${dd(a.getUTCMonth() + 1)}`} ${hora}`;
}
