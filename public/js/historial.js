// Historial de boletas: solo en este dispositivo (localStorage). Máximo 100.
const CLAVE = 'loter.historial.v1';

const leer = () => {
  try { return JSON.parse(localStorage.getItem(CLAVE)) || []; } catch { return []; }
};
const escribir = lista => localStorage.setItem(CLAVE, JSON.stringify(lista.slice(0, 100)));

export const listar = juego => leer().filter(b => b.juego === juego);

export function guardar(b) {
  const id = `${b.juego}:${b.numeros.join('-')}:${b.plus ?? ''}`;
  escribir([{ ...b, id, guardada: new Date().toISOString() }, ...leer().filter(x => x.id !== id)]);
}

export const borrar = id => escribir(leer().filter(x => x.id !== id));
