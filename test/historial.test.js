// Historial de boletas (localStorage simulado): guardar, borrar un juego y deshacer.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as H from '../public/js/historial.js';

const CLAVE = 'loter.historial.v1';
const almacen = (inicial = {}) => {
  const m = new Map(Object.entries(inicial));
  return { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), m };
};
const boleta = (juego, numeros, plus) => ({ juego, numeros, plus, modalidades: ['tradicional'] });

test('borrar el historial de un juego deja los de los otros y "deshacer" lo devuelve igual', () => {
  const a = almacen();
  H.usarAlmacen(a);
  H.guardar(boleta('quini6', [1, 2, 3, 4, 5, 6]));
  H.guardar(boleta('lotoplus', [1, 2, 3, 4, 5, 6], 7));
  H.guardar(boleta('quini6', [7, 8, 9, 10, 11, 12]));
  const antes = a.getItem(CLAVE);
  const borradas = H.borrarJuego('quini6');
  assert.equal(borradas.length, 2);
  assert.equal(H.listar('quini6').length, 0);
  assert.equal(H.listar('lotoplus').length, 1);
  assert.equal(H.restaurar(borradas), 2);
  assert.equal(a.getItem(CLAVE), antes); // mismo orden y mismo contenido
});

test('deshacer después de volver a guardar la misma jugada no la duplica', () => {
  H.usarAlmacen(almacen());
  H.guardar(boleta('quini6', [1, 2, 3, 4, 5, 6]));
  const borradas = H.borrarJuego('quini6');
  H.guardar(boleta('quini6', [1, 2, 3, 4, 5, 6]));
  H.restaurar(borradas);
  assert.equal(H.listar('quini6').length, 1);
});

test('si el dispositivo no deja escribir, no se informa como borrado y no se pierde nada', () => {
  const a = almacen();
  H.usarAlmacen(a);
  H.guardar(boleta('telekino', [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15]));
  a.setItem = () => { throw new Error('QuotaExceededError'); };
  assert.deepEqual(H.borrarJuego('telekino'), []);
  assert.equal(H.listar('telekino').length, 1);
});

test('historial dañado o vacío: no rompe y no borra nada', () => {
  H.usarAlmacen(almacen({ [CLAVE]: '{no es json' }));
  assert.deepEqual(H.listar('quini6'), []);
  assert.deepEqual(H.borrarJuego('quini6'), []);
  H.usarAlmacen(almacen({ [CLAVE]: '{"a":1}' }));
  assert.deepEqual(H.listar('quini6'), []);
});

// --- Revisión adversarial (cada test reproduce un hallazgo) ---
test('H5: deshacer dos borrados con la misma jugada no la duplica', () => {
  H.usarAlmacen(almacen());
  H.guardar(boleta('quini6', [1, 2, 3, 4, 5, 6]));
  const a = H.borrarJuego('quini6');
  H.guardar(boleta('quini6', [1, 2, 3, 4, 5, 6]));
  const b = H.borrarJuego('quini6');
  H.restaurar([...a, ...b]);
  assert.equal(H.listar('quini6').length, 1);
});

test('H6: si por el tope de 100 no se recupera nada, deshacer no informa éxito', () => {
  H.usarAlmacen(almacen());
  for (let i = 0; i < 100; i++) H.guardar(boleta(i < 10 ? 'quini6' : 'telekino', [i, 1, 2, 3, 4, 5]));
  const borradas = H.borrarJuego('quini6');
  for (let i = 0; i < 10; i++) H.guardar(boleta('lotoplus', [i, 7, 8, 9, 10, 11]));
  assert.equal(H.restaurar(borradas), 0); // cantidad recuperada
});

test('H7: entradas dañadas o sin fecha no rompen la pantalla ni quedan como "la más nueva"', () => {
  const a = almacen({ [CLAVE]: JSON.stringify([null, { juego: 'quini6' }, { juego: 'quini6', numeros: [1, 2, 3, 4, 5, 6], id: 'quini6:1-2-3-4-5-6:', guardada: '2026-12-01T00:00:00.000Z' }]) });
  H.usarAlmacen(a);
  assert.equal(H.listar('quini6').length, 1);
  H.usarAlmacen(almacen({ [CLAVE]: JSON.stringify([{ juego: 'quini6', numeros: [9, 8, 7, 6, 5, 4], id: 'v', guardada: '2026-12-02T00:00:00.000Z' }, { juego: 'quini6', numeros: [1, 2, 3, 4, 5, 6], id: 'x' }]) }));
  const borradas = H.borrarJuego('quini6');
  H.restaurar(borradas);
  assert.equal(H.listar('quini6')[0].id, 'v');
});
