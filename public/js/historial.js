// Historial de boletas: solo en este dispositivo (localStorage). Máximo 100 entre todos los juegos.
const CLAVE = 'loter.historial.v1';
const MAXIMO = 100;

// `almacen` se puede reemplazar en los tests (por defecto, el localStorage del navegador).
let almacen = globalThis.localStorage;
export const usarAlmacen = a => { almacen = a; };

// Solo entradas con forma de boleta (un dato dañado no rompe la pantalla).
const valida = b => b && typeof b === 'object' && typeof b.juego === 'string' && Array.isArray(b.numeros) && typeof b.id === 'string';
const leer = () => {
  try { const l = JSON.parse(almacen.getItem(CLAVE)); return Array.isArray(l) ? l.filter(valida) : []; } catch { return []; }
};
const hora = b => (typeof b.guardada === 'string' ? b.guardada : ''); // sin fecha: como la más vieja
// Devuelve false si el dispositivo no dejó guardar (lleno o modo privado): no se pierde lo que ya había.
const escribir = lista => {
  try { almacen.setItem(CLAVE, JSON.stringify(lista.slice(0, MAXIMO))); return true; } catch { return false; }
};

export const listar = juego => leer().filter(b => b.juego === juego);

export function guardar(b) {
  const id = `${b.juego}:${b.numeros.join('-')}:${b.plus ?? ''}`;
  const lista = leer();
  // Hora siempre posterior a la de la última guardada: el orden por hora es el orden de la lista (sirve para deshacer).
  const t = Math.max(Date.now(), (Date.parse(lista[0]?.guardada) || 0) + 1);
  return escribir([{ ...b, id, guardada: new Date(t).toISOString() }, ...lista.filter(x => x.id !== id)]);
}

export const borrar = id => escribir(leer().filter(x => x.id !== id));

// Borra todas las boletas de un juego (las de los otros juegos quedan). Devuelve las borradas, para poder deshacer;
// si no se pudo escribir, devuelve [] y el historial queda como estaba.
export function borrarJuego(juego) {
  const todas = leer();
  const borradas = todas.filter(b => b.juego === juego);
  if (!borradas.length) return [];
  return escribir(todas.filter(b => b.juego !== juego)) ? borradas : [];
}

// Deshacer: vuelve a poner las boletas borradas. Si la misma jugada está repetida (guardada de nuevo, o en dos
// borrados seguidos), queda la más nueva. Devuelve cuántas se recuperaron (0 si no se pudo escribir o si no
// entraron por el máximo de 100 boletas).
export function restaurar(borradas) {
  const porId = new Map();
  for (const b of [...leer(), ...borradas.filter(valida)]) {
    const otra = porId.get(b.id);
    if (!otra || hora(b) > hora(otra)) porId.set(b.id, b);
  }
  const juntas = [...porId.values()].sort((a, b) => hora(b).localeCompare(hora(a)));
  if (!escribir(juntas)) return 0;
  const quedaron = new Set(leer().map(b => b.id));
  return new Set(borradas.filter(b => valida(b) && quedaron.has(b.id)).map(b => b.id)).size;
}
