// Tests del control de boletas con sorteos reales de data/. Correr: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parsearCsv, normFecha } from '../public/js/datos.js';
import { controlar } from '../public/js/control.js';

const cargar = j => parsearCsv(readFileSync(new URL(`../data/${j}.csv`, import.meta.url), 'utf8'), j);
const buscar = (j, n) => cargar(j).find(s => s.sorteo === n);
const por = (r, clave) => r.resultados.find(m => m.clave === clave);

test('normaliza los dos formatos de fecha', () => {
  assert.equal(normFecha('16-12-2026'), '2026-12-16');
  assert.equal(normFecha('13/12/2026'), '2026-12-13');
  assert.equal(cargar('telekino')[0].fecha, '2026-12-13');
});

test('los CSV se cargan completos y ordenados', () => {
  for (const [j, cant, tam] of [['quini6', 105, 6], ['lotoplus', 105, 6], ['telekino', 52, 15]]) {
    const s = cargar(j);
    assert.ok(s.length >= cant, j); // pueden entrar sorteos nuevos con "Actualizar"
    assert.ok(s[0].sorteo > s.at(-1).sorteo);
    assert.ok(s.every(x => x[j === 'telekino' ? 'telekino' : 'tradicional'].length === tam), j);
  }
});

const q = buscar('quini6', 3435); // trad 01 08 13 25 28 44 · seg 02 07 19 26 31 45 · rev 07 10 12 25 38 40 · ss 00 02 03 15 19 44 (pagó 5)

test('Quini 6: 6 aciertos en Tradicional + Pozo Extra', () => {
  const r = controlar('quini6', { numeros: [1, 8, 13, 25, 28, 44] }, q);
  assert.equal(por(r, 'tradicional').premio, true);
  assert.match(por(r, 'tradicional').nota, /vacante/);
  assert.equal(por(r, 'revancha').aciertos.length, 1);
  assert.equal(por(r, 'extra').premio, true);
  assert.equal(r.gano, true);
});

test('Quini 6: 5 aciertos paga y Pozo Extra suma entre modalidades', () => {
  const r = controlar('quini6', { numeros: [1, 8, 13, 25, 28, 45] }, q);
  assert.equal(por(r, 'tradicional').aciertos.length, 5);
  assert.equal(por(r, 'tradicional').premio, true);
  assert.equal(por(r, 'extra').premio, true); // 45 sale de La Segunda
});

test('Quini 6: Siempre Sale paga según los aciertos del sorteo', () => {
  assert.equal(por(controlar('quini6', { numeros: [0, 2, 3, 15, 19, 30] }, q), 'siempre_sale').premio, true);
  const r = controlar('quini6', { numeros: [0, 2, 3, 15, 20, 30] }, q);
  assert.equal(por(r, 'siempre_sale').premio, false);
  assert.equal(r.gano, false);
});

test('Quini 6: solo controla las modalidades jugadas (sin Pozo Extra)', () => {
  const r = controlar('quini6', { numeros: [1, 8, 13, 25, 28, 44] }, q, ['tradicional']);
  assert.deepEqual(r.resultados.map(m => m.clave), ['tradicional']);
});

const l = buscar('lotoplus', 3944); // plus 5 · trad 13 22 23 28 32 40 · sos 03 24 29 41 43 44 (pagó 4)

test('Loto Plus: Número Plus solo paga con el premio mayor', () => {
  const trad = [13, 22, 23, 28, 32, 40];
  assert.equal(por(controlar('lotoplus', { numeros: trad, plus: 5 }, l), 'plus').premio, true);
  assert.equal(por(controlar('lotoplus', { numeros: trad, plus: 6 }, l), 'plus').premio, false);
  const sinMayor = por(controlar('lotoplus', { numeros: [13, 22, 23, 28, 32, 1], plus: 5 }, l), 'plus');
  assert.equal(sinMayor.premio, false);
  assert.equal(sinMayor.aciertos.length, 1);
});

test('Loto Plus: Sale o Sale con 4 aciertos', () => {
  const r = controlar('lotoplus', { numeros: [3, 24, 29, 41, 1, 2] }, l);
  assert.equal(por(r, 'sale_o_sale').premio, true);
  assert.equal(r.resultados.some(m => m.clave === 'plus'), false); // sin Plus elegido no aparece
});

const t = buscar('telekino', 2458);

test('Telekino: 15 y 12 pagan, 11 no', () => {
  assert.equal(por(controlar('telekino', { numeros: t.telekino }, t), 'telekino').premio, true);
  const doce = [...t.telekino.slice(0, 12), 3, 4, 5];
  assert.equal(por(controlar('telekino', { numeros: doce }, t), 'telekino').premio, true);
  const once = [...t.telekino.slice(0, 11), 3, 4, 5, 7];
  assert.equal(por(controlar('telekino', { numeros: once }, t), 'telekino').premio, false);
});

test('Rekino: 15 gana, 14 es posible premio', () => {
  assert.equal(por(controlar('telekino', { numeros: t.rekino }, t), 'rekino').premio, true);
  const catorce = t.rekino.map(n => (n === 5 ? 3 : n));
  const r = por(controlar('telekino', { numeros: catorce }, t), 'rekino');
  assert.equal(r.aciertos.length, 14);
  assert.equal(r.premio, null);
});

test('Loto Plus: Match paga 6, 5 y 4 aciertos (confirmado), 3 no', () => {
  // Match del 3944: 13 19 34 40 43 45
  for (const [nums, premio] of [[[13, 19, 34, 40, 43, 45], true], [[13, 19, 34, 40, 43, 1], true], [[13, 19, 34, 40, 2, 1], true], [[13, 19, 34, 3, 2, 1], false]]) {
    assert.equal(por(controlar('lotoplus', { numeros: nums }, l, ['match']), 'match').premio, premio, nums.join(' '));
  }
});

test('Quini 6: Pozo Extra solo con Tradicional (incluye La Segunda) + Revancha (confirmado)', () => {
  const j = { numeros: [1, 8, 13, 25, 28, 45] };
  assert.equal(por(controlar('quini6', j, q, ['tradicional', 'la_segunda']), 'extra'), undefined);
  assert.equal(por(controlar('quini6', j, q, ['tradicional', 'la_segunda', 'revancha']), 'extra').premio, true);
});

test('Loto Plus: el Número Plus también paga con 6 aciertos en Sale o Sale (confirmado)', () => {
  const sos = [3, 24, 29, 41, 43, 44]; // Sale o Sale del 3944, Plus 5
  assert.equal(por(controlar('lotoplus', { numeros: sos, plus: 5 }, l), 'plus').premio, true);
  assert.equal(por(controlar('lotoplus', { numeros: sos, plus: 4 }, l), 'plus').premio, false);
  assert.equal(por(controlar('lotoplus', { numeros: [3, 24, 29, 41, 43, 1], plus: 5 }, l), 'plus').premio, false);
});

test('Ganadores de niveles menores: premio de 5 aciertos con monto y tabla del sorteo', () => {
  const vacio = { trad_ganadores_5: '', trad_premio_5: '', trad_ganadores_4: '', trad_premio_4: '', seg_ganadores_5: '', seg_premio_5: '', seg_ganadores_4: '', seg_premio_4: '' };
  const s = { ...q, ...vacio, trad_ganadores_5: '15', trad_premio_5: '3801993', trad_ganadores_4: '1083', trad_premio_4: '15797', ss_premio: '511603552' };
  const r = controlar('quini6', { numeros: [1, 8, 13, 25, 28, 3] }, s, ['tradicional', 'la_segunda']);
  const t = por(r, 'tradicional');
  assert.equal(t.premio, true);
  assert.equal(t.nota, 'Premio de 5 aciertos: $3.801.993 (15 ganadores en ese sorteo)');
  assert.match(t.ganadores, /^6: .* · 5: 15 ganadores, \$3\.801\.993 c\/u · 4: 1\.083 ganadores, \$15\.797 c\/u$/);
  assert.equal(por(r, 'la_segunda').ganadores, ''); // sin datos de 5 y 4: no se muestra nada
  // Sin monto publicado: se mantiene el aviso de siempre.
  const sin = controlar('quini6', { numeros: [1, 8, 13, 25, 28, 3] }, { ...q, ...vacio }, ['tradicional']);
  assert.equal(por(sin, 'tradicional').nota, 'Premio de 5 aciertos (monto en el extracto oficial)');
});

test('próximo sorteo: días de cada juego y sorteo ya cargado', async () => {
  const { proximoSorteo } = await import('../public/js/ui-boletas.js');
  const { JUEGOS } = await import('../public/js/reglas.js');
  const dom = new Date(2026, 11, 20); // domingo 20/12/2026
  assert.equal(proximoSorteo(JUEGOS.quini6, '2026-12-16', dom), 'hoy');            // el del domingo todavía no está
  assert.equal(proximoSorteo(JUEGOS.quini6, '2026-12-20', dom), 'miércoles 23/12'); // ya cargado el de hoy
  assert.equal(proximoSorteo(JUEGOS.lotoplus, '2026-12-19', dom), 'miércoles 23/12');
  assert.equal(proximoSorteo(JUEGOS.telekino, '2026-12-13', dom), 'hoy');
  assert.equal(proximoSorteo(JUEGOS.lotoplus, '2026-12-19', new Date(2026, 11, 22)), 'mañana'); // martes → miércoles
});
