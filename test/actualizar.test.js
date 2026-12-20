// Tests de los lectores de fuentes, con fragmentos reales guardados en test/fuentes/ (sin internet).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { monto } from '../server/actualizar/comun.js';
import * as quini6 from '../server/actualizar/quini6.js';
import * as lotoplus from '../server/actualizar/lotoplus.js';
import * as telekino from '../server/actualizar/telekino.js';
import { leerCsv, validar } from '../server/actualizar/index.js';

const fuente = f => readFileSync(new URL(`./fuentes/${f}`, import.meta.url), 'utf8');
const csv = async j => (await leerCsv(new URL(`../data/${j}.csv`, import.meta.url))).filas;
const fila = async (j, n) => (await csv(j)).find(f => f.sorteo === String(n));
// Compara solo las columnas que leyó el parser.
// (las columnas de niveles menores se comparan solo si el CSV ya las tiene)
const igual = (leido, esperado) => { for (const c of Object.keys(leido)) if (c in esperado) assert.equal(String(leido[c]), esperado[c], c); };

test('monto: separadores de miles, decimales y errores de tipeo', () => {
  assert.equal(monto('$ 3.300.978.290'), '3300978290');
  assert.equal(monto('$1.782.498.607,44.-'), '1782498607');
  assert.equal(monto('$ 172.945.87.-'), ''); // monto mal escrito en una nota: no se guarda
});

test('Quini 6: página con ganadores (3432) igual al CSV', async () => {
  igual(quini6.parsear(fuente('quini6-3432.txt'), 3432, '06-12-2026'), await fila('quini6', 3432));
});

test('Quini 6: rechaza una página de otro sorteo', () => {
  assert.throws(() => quini6.parsear(fuente('quini6-3432.txt'), 3433, '09-12-2026'), /no es del sorteo/);
});

test('Loto Plus: números (3944) iguales al CSV y sorteo futuro = null', async () => {
  igual(lotoplus.parsearNumeros(fuente('loto-3944.html'), 3944), await fila('lotoplus', 3944));
  assert.equal(lotoplus.parsearNumeros('<html>sin resultados</html>', 3945), null);
});

test('Loto Plus: notas de c5n con distinta redacción', async () => {
  igual(lotoplus.parsearNota(fuente('c5n-3943.txt'), await fila('lotoplus', 3943)), await fila('lotoplus', 3943));
  igual(lotoplus.parsearNota(fuente('c5n-3853.txt'), await fila('lotoplus', 3853)), await fila('lotoplus', 3853));
});

test('Loto Plus: nota con números de otro sorteo se descarta (error típico de c5n)', async () => {
  assert.equal(lotoplus.parsearNota(fuente('c5n-3943.txt'), await fila('lotoplus', 3944)), null);
});

test('Telekino: números (2458) y notas de diariouno', async () => {
  igual(telekino.parsearNumeros(fuente('telekino-2458.txt'), 2458), await fila('telekino', 2458));
  assert.equal(telekino.parsearNumeros(fuente('telekino-2458.txt'), 2459), null);
  igual(telekino.parsearNota(fuente('diariouno-2456.txt'), await fila('telekino', 2456)), await fila('telekino', 2456));
  // Nota sin datos de ganadores: no se inventa nada.
  assert.equal(telekino.parsearNota(fuente('diariouno-2454.txt'), await fila('telekino', 2454)), null);
});


// --- Hallazgos de la revisión adversarial (cada test reproduce uno) ---
import { pendiente, completarFila } from '../server/actualizar/index.js';
import { writeFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

test('R1: una fila de Quini con La Segunda en "?" cuenta como pendiente', () => {
  assert.equal(pendiente('quini6', { trad_ganadores_6: '0', seg_ganadores_6: '?', rev_ganadores_6: '0' }), true);
  assert.equal(pendiente('quini6', { trad_ganadores_6: '0', seg_ganadores_6: '1', rev_ganadores_6: '0' }), false);
});

test('R2: completar solo llena celdas vacías o "?", nunca pisa datos', () => {
  const f = { trad_ganadores_6: '?', trad_pozo_6: '', sos_aciertos: '5', desq_ganadores_6: 'I' };
  completarFila(f, { trad_ganadores_6: '0', trad_pozo_6: '123', sos_aciertos: '', desq_ganadores_6: '0' });
  assert.deepEqual(f, { trad_ganadores_6: '0', trad_pozo_6: '123', sos_aciertos: '5', desq_ganadores_6: 'I' });
});

test('R4: validar rechaza fechas imposibles, repetidas y números inválidos', () => {
  const ult = { sorteo: '3435', fecha: '16-12-2026' };
  const ok = { sorteo: 3436, fecha: '20-12-2026', tradicional: '01 02 03 04 05 06', la_segunda: '01 02 03 04 05 06', revancha: '01 02 03 04 05 06', siempre_sale: '01 02 03 04 05 06' };
  assert.doesNotThrow(() => validar([ok], ult, 'quini6'));
  assert.throws(() => validar([{ ...ok, sorteo: 3437 }], ult, 'quini6'), /falta el sorteo 3436/);
  assert.throws(() => validar([{ ...ok, fecha: '10-12-2026' }], ult, 'quini6'), /fecha/);
  assert.throws(() => validar([{ ...ok, fecha: '31-02-2027' }], ult, 'quini6'), /fecha/);
  assert.throws(() => validar([{ ...ok, fecha: '16-12-2026' }], ult, 'quini6'), /fecha/);
  assert.throws(() => validar([{ ...ok, revancha: '01 02 03 04 05 46' }], ult, 'quini6'), /revancha/);
});

test('R5: leerCsv ignora líneas en blanco y rechaza filas con columnas de más', async () => {
  const d = mkdtempSync(join(tmpdir(), 'loter-'));
  writeFileSync(join(d, 'a.csv'), 'sorteo,fecha\n2,02-01-2026\n\n1,01-01-2026\n');
  assert.equal((await leerCsv(join(d, 'a.csv'))).filas.length, 2);
  writeFileSync(join(d, 'b.csv'), 'sorteo,fecha\n2,02-01-2026,extra\n');
  await assert.rejects(leerCsv(join(d, 'b.csv')), /columnas/);
});

test('P1/P2: Loto, cada renglón de aciertos se lee por separado y Sale o Sale dudoso queda sin dato', async () => {
  const f = await fila('lotoplus', 3944);
  const nota = 'Tradicional del x Números ganadores: 13 - 22 - 23 - 28 - 32 - 40 6 aciertos: vacante. 5 aciertos: 12 ganadores $ 5.000 '
    + 'Loto Match del x Números ganadores: 13 - 19 - 34 - 40 - 43 - 45 6 aciertos: 1 ganador. 5 aciertos: vacante $ 5.000 '
    + 'Loto Desquite del x Números ganadores: 00 - 12 - 25 - 33 - 38 - 40 6 aciertos: sin ganadores. 5 aciertos: 12 ganadores $ 5.000 '
    + 'Loto Sale o Sale del x Números ganadores: 03 - 24 - 29 - 41 - 43 - 44 6 aciertos: 0 ganadores 5 aciertos: un ganador 4 aciertos: 40 ganadores $ 1';
  const g = lotoplus.parsearNota(nota, f);
  assert.deepEqual([g.trad_ganadores_6, g.trad_pozo_6, g.match_ganadores_6, g.match_pozo_6, g.desq_ganadores_6, g.desq_pozo_6], ['0', '', '1', '', '0', '']);
  assert.deepEqual([g.sos_aciertos, g.sos_ganadores], ['', '']);
});

test('P3: monto rechaza comas como separador de miles', () => {
  assert.equal(monto('5,000,000'), '');
  assert.equal(monto('$ 1,306'), '');
  assert.equal(monto('$ 8.258,93'), '8258');
});

test('P5: Rekino no toma el premio de una nota recomendada que sigue', async () => {
  const f = await fila('telekino', 2458);
  const n = s => s.split(' ').join(' - ');
  const nota = `Resultados del Telekino 2458 del domingo 13 de diciembre ${n(f.telekino)} 15 aciertos VACANTE REKINO : ${n(f.rekino)} Leé también: Telekino sorteo 2409: 1 ganador ganó $ 9.999.999`;
  assert.equal(telekino.parsearNota(nota, f), null);
});

test('P8: Quini verifica que la fecha de la lista coincida con la página', () => {
  assert.throws(() => quini6.parsear(fuente('quini6-3432.txt'), 3432, '07-12-2026'), /no es del sorteo/);
});

test('Loto: si la página muestra un sorteo anterior, el pedido todavía no salió (null, no error)', () => {
  const html = fuente('loto-3944.html');
  assert.equal(lotoplus.parsearNumeros(html, 3945), null);
});

// --- Niveles menores de premio (ganadores y premio por ganador) ---
const sub = (o, pre) => Object.fromEntries(Object.entries(o).filter(([k]) => k.startsWith(pre)));

test('Quini 6 (3432): 5 y 4 aciertos, premio c/u de Siempre Sale y Pozo Extra', () => {
  const f = quini6.parsear(fuente('quini6-3432.txt'), 3432, '06-12-2026');
  assert.deepEqual(sub(f, 'trad_'), { trad_ganadores_6: '0', trad_pozo_6: '2433236551', trad_ganadores_5: '15', trad_premio_5: '3801993', trad_ganadores_4: '1083', trad_premio_4: '15797' });
  assert.deepEqual(sub(f, 'seg_'), { seg_ganadores_6: '0', seg_pozo_6: '1100000000', seg_ganadores_5: '22', seg_premio_5: '2592268', seg_ganadores_4: '1093', seg_premio_4: '15653' });
  assert.equal(f.rev_ganadores_5, undefined); // la Revancha solo paga 6
  assert.deepEqual([f.ss_aciertos, f.ss_ganadores, f.ss_premio, f.extra_ganadores, f.extra_premio], ['6', '1', '511603552', '1905', '104986']);
});

test('Quini 6: si la página no trae 5 y 4 aciertos, quedan vacíos (no se inventan)', () => {
  const t = fuente('quini6-3432.txt').replace(/ 5 15 \$ 3\.801\.993,60 4 1083 \$ 15\.797,76/, '');
  const f = quini6.parsear(t, 3432, '06-12-2026');
  assert.deepEqual([f.trad_ganadores_6, f.trad_ganadores_5, f.trad_premio_4, f.seg_ganadores_5], ['0', '', '', '22']);
});

test('Loto Plus (c5n 3943 y 3853): 5 y 4 aciertos de Tradicional y Match, premio del Sale o Sale', async () => {
  const a = lotoplus.parsearNota(fuente('c5n-3943.txt'), await fila('lotoplus', 3943));
  assert.deepEqual([a.trad_ganadores_5, a.trad_premio_5, a.trad_ganadores_4, a.trad_premio_4], ['8', '2817327', '567', '7950']);
  assert.deepEqual([a.match_ganadores_5, a.match_premio_5, a.match_ganadores_4, a.match_premio_4], ['32', '704332', '638', '7065']);
  assert.deepEqual([a.sos_aciertos, a.sos_ganadores, a.sos_premio], ['5', '7', '8293431']);
  const b = lotoplus.parsearNota(fuente('c5n-3853.txt'), await fila('lotoplus', 3853));
  // Nota vieja: "Premio" es el pozo total del nivel (igual en Tradicional y Match) → se divide por los ganadores.
  assert.deepEqual([b.trad_ganadores_5, b.trad_premio_5, b.match_ganadores_5, b.match_premio_5], ['1', '17046745', '24', '710281']);
  assert.deepEqual([b.trad_ganadores_4, b.trad_premio_4, b.match_ganadores_4, b.match_premio_4], ['255', '13370', '844', '4040']); // "844 ganadoes"
  assert.deepEqual([b.sos_ganadores, b.sos_premio], ['7', '6272612']);
});

test('Loto Plus: premios que no cuadran ni como total ni por ganador quedan vacíos', () => {
  const m = { trad_ganadores_5: '4', trad_premio_5: '20115216', match_ganadores_5: '43', match_premio_5: '35775194', // nota 3917
    trad_ganadores_4: '100', trad_premio_4: '5000', match_ganadores_4: '200', match_premio_4: '2500' };
  const o = lotoplus.premiosPorGanador(m, { sos_aciertos: '5', sos_ganadores: '2', sos_premio: '900' });
  assert.deepEqual([o.trad_premio_5, o.match_premio_5, o.trad_premio_4, o.match_premio_4, o.sos_premio], ['', '', '5000', '2500', '900']);
  // Si la nota no deja deducir el modo, el Sale o Sale tampoco se guarda.
  const d = lotoplus.premiosPorGanador({ ...m, trad_premio_4: '', match_premio_4: '' }, { sos_ganadores: '2', sos_premio: '900' });
  assert.equal(d.sos_premio, '');
});

test('Telekino (diariouno 2456): 14, 13 y 12 aciertos con premio c/u', async () => {
  const g = telekino.parsearNota(fuente('diariouno-2456.txt'), await fila('telekino', 2456));
  assert.deepEqual(sub(g, 'telekino_'), {
    telekino_ganadores_14: '24', telekino_premio_14: '601400', telekino_ganadores_13: '698', telekino_premio_13: '62418',
    telekino_ganadores_12: '7907', telekino_premio_12: '18896', telekino_ganadores_15: '1', telekino_premio_15: '1838447559',
  });
});

test('Telekino 2428: monto con error de tipeo ("$606-758 c/u") queda vacío, no se guarda $606', async () => {
  const { montoEn } = await import('../server/actualizar/comun.js');
  assert.equal(montoEn(' 19 ganadores ($606-758 c/u) '), '');
  assert.equal(montoEn(' 661 ganadores ($52.645 c/u) '), '52645');
  assert.equal(montoEn(' 567 ganadores . Premio: $ 7.950.- Loto Match'), '7950');
});

// --- Revisión adversarial de la migración de columnas (cada test reproduce un hallazgo) ---
import { completarHistorial, actualizarTodo, escribirCsv } from '../server/actualizar/index.js';
import { existsSync, readdirSync, openSync, closeSync } from 'node:fs';

const CAB_TK = 'sorteo,fecha,telekino,rekino,telekino_ganadores_15,telekino_premio_15,rekino_ganadores,rekino_premio_cu';
const dirTk = () => {
  const d = mkdtempSync(join(tmpdir(), 'loter-'));
  writeFileSync(join(d, 'telekino.csv'), `${CAB_TK}\n2458,13/12/2026,01 02 03 04 05 06 07 08 09 10 11 12 13 14 15,01 02 03 04 05 06 07 08 09 10 11 12 13 14 15,0,,3,100\n`);
  return d;
};
const lectorFalso = { ganadores: async () => ({ telekino_ganadores_14: '5', telekino_premio_14: '1000' }) };

test('M1: con otra actualización en curso (candado), no se escribe y se avisa', async () => {
  const d = dirTk();
  writeFileSync(join(d, 'actualizando.lock'), String(Date.now()));
  await assert.rejects(completarHistorial(d, 'telekino', lectorFalso), /otra actualización en curso/);
  const r = await actualizarTodo(d);
  assert.ok(r.every(j => !j.ok && /otra actualización en curso/.test(j.avisos[0])));
});

test('M2: la migración de columnas guarda un respaldo aparte que no se rota', async () => {
  const d = dirTk();
  await completarHistorial(d, 'telekino', lectorFalso);
  assert.ok(existsSync(join(d, 'respaldo', 'antes-de-niveles-telekino.csv')));
  assert.match(readFileSync(join(d, 'respaldo', 'antes-de-niveles-telekino.csv'), 'utf8'), new RegExp(`^${CAB_TK}\n`));
  assert.match(readFileSync(join(d, 'telekino.csv'), 'utf8'), /,5,1000,,,,\n$/);
  assert.ok(!existsSync(join(d, 'actualizando.lock'))); // el candado se libera
});

test('M3: si el CSV está abierto un momento (Windows), la escritura reintenta y sale bien', async () => {
  const d = dirTk(), ruta = join(d, 'telekino.csv');
  const fd = openSync(ruta, 'r');
  setTimeout(() => closeSync(fd), 300);
  const { cols, filas } = await leerCsv(ruta);
  await escribirCsv(d, 'telekino', cols, filas);
  assert.equal(readdirSync(d).filter(f => f.endsWith('.tmp')).length, 0);
});

// --- Revisión adversarial de los lectores de niveles menores (cada test reproduce un hallazgo) ---
import { ganadoresEn } from '../server/actualizar/comun.js';
const notaTk = async reemplazo => {
  const f = await fila('telekino', 2456);
  return telekino.parsearNota(fuente('diariouno-2456.txt').replace(/14 aciertos[^]*?(?=REKINO)/, reemplazo), f);
};

test('L1: Telekino sin "c/u" (posible pozo total) no guarda el premio', async () => {
  const g = await notaTk('14 aciertos: 24 ganadores. Pozo: $14.433.600 13 aciertos 698 ganadores ($62.418 c/u) 12 aciertos 7.907 ganadores ($18.896 c/u) ');
  assert.deepEqual([g.telekino_ganadores_14, g.telekino_premio_14, g.telekino_premio_13], ['24', '', '62418']);
});

test('L2: Telekino no toma un "$" de otro párrafo para el último nivel', async () => {
  const g = await notaTk('14 aciertos 24 ganadores ($601.400 c/u) 13 aciertos 698 ganadores ($62.418 c/u) 12 aciertos: 7.907 ganadores. Pozo estimado para el próximo sorteo: $1.900 millones ');
  assert.deepEqual([g.telekino_ganadores_12, g.telekino_premio_12], ['7907', '']);
});

test('L3: "vacante" más adelante en el renglón no borra una cantidad de ganadores', () => {
  assert.equal(ganadoresEn(' 7.907 ganadores ($18.896 c/u). El pozo principal vuelve a quedar vacante. '), '7907');
  assert.equal(ganadoresEn(' 567 ganadores . Premio: $ 7.950.- El Tradicional quedó vacante. '), '567');
  assert.equal(ganadoresEn(' Vacante. Pozo: $ 5.048.816.489.- '), '0');
});

test('L4: un monto seguido de "Ganadores" no se toma como cantidad de ganadores', () => {
  assert.equal(ganadoresEn(' Premio: $ 2.817.327. Ganadores: 8. '), null);
  assert.equal(ganadoresEn(' Pozo: $ 2.916.717.115. Ganadores: 1. '), null);
  assert.equal(ganadoresEn(' $601.400. Ganadores: 24 '), null);
  assert.equal(ganadoresEn(' 844 ganadoes. '), '844');
});

test('L5: premio copiado de Tradicional a Match (error de c5n) no se toma como "total"', () => {
  const o = lotoplus.premiosPorGanador({ trad_ganadores_5: '8', trad_premio_5: '2817327', match_ganadores_5: '32', match_premio_5: '2817327',
    trad_ganadores_4: '567', trad_premio_4: '7950', match_ganadores_4: '638', match_premio_4: '7065' }, {});
  assert.deepEqual([o.trad_premio_5, o.match_premio_5, o.trad_premio_4, o.match_premio_4], ['', '', '7950', '7065']);
});

test('L6: Quini con "5 Vacante $ X" no guarda el pozo como premio por ganador', () => {
  const t = fuente('quini6-3432.txt').replace('5 22 $ 2.592.268,36', '5 Vacante $ 57.029.904,00');
  const f = quini6.parsear(t, 3432, '06-12-2026');
  assert.deepEqual([f.seg_ganadores_5, f.seg_premio_5], ['0', '']);
});

test('L7 (Loto 3888): un solo nivel con premios iguales no alcanza para tomarlo como "total"', () => {
  const o = lotoplus.premiosPorGanador({ trad_ganadores_5: '', trad_premio_5: '', match_ganadores_5: '', match_premio_5: '',
    trad_ganadores_4: '141', trad_premio_4: '25098', match_ganadores_4: '132', match_premio_4: '25098' }, { sos_ganadores: '15', sos_premio: '2839590' });
  assert.deepEqual([o.trad_premio_4, o.match_premio_4, o.sos_premio], ['', '', '']);
});
