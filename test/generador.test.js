// Generador de combinaciones: todo lo generado cumple el criterio de CLAUDE.md.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generar, fallas } from '../public/js/generador.js';

// Azar con semilla (para que el test sea repetible).
const semilla = s => () => ((s = (s * 1664525 + 1013904223) % 2 ** 32) / 2 ** 32);

test('fallas: detecta cada criterio', () => {
  assert.deepEqual(fallas([4, 13, 22, 33, 38, 41]), []); // ejemplo de la referencia
  assert.match(fallas([1, 3, 5, 7, 9, 40]).join(), /mayores a 31/);
  assert.match(fallas([2, 4, 6, 33, 38, 40]).join(), /3 pares/);
  assert.match(fallas([1, 2, 33, 36, 40, 45]).join(), /consecutivos/);
  assert.match(fallas([32, 34, 36, 41, 43, 45]).join(), /suma/);
});

test('500 combinaciones generadas: todas cumplen, sin repetidas, números 00-45', () => {
  const c = generar({ cantidad: 500, azar: semilla(7) });
  assert.equal(new Set(c.map(x => x.numeros.join('-'))).size, 500);
  for (const x of c) {
    assert.deepEqual(fallas(x.numeros), [], x.numeros.join(' '));
    assert.ok(x.numeros.every(n => n >= 0 && n <= 45));
    assert.equal(x.plus, null);
  }
});

test('con calientes: cada combinación incluye 2 de ellos y sigue cumpliendo', () => {
  const calientes = [8, 14, 7, 25, 21, 36, 40, 42];
  for (const x of generar({ cantidad: 50, calientes, azar: semilla(3) })) {
    assert.ok(x.numeros.filter(n => calientes.includes(n)).length >= 2, x.numeros.join(' '));
    assert.deepEqual(fallas(x.numeros), []);
  }
});

test('Loto Plus: Número Plus entre 0 y 9', () => {
  for (const x of generar({ cantidad: 30, plus: true, azar: semilla(11) })) assert.ok(x.plus >= 0 && x.plus <= 9);
});

test('el azar por defecto (crypto) funciona', () => {
  assert.equal(generar({ cantidad: 3 }).length, 3);
});
