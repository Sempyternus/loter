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

test('P3: monto rechaza comas como separador de miles', () => {
  assert.equal(monto('5,000,000'), '');
  assert.equal(monto('$ 1,306'), '');
  assert.equal(monto('$ 8.258,93'), '8258');
});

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

// --- Fuentes oficiales (fragmentos reales en test/fuentes/) ---
// Fila esperada como en el CSV, para comparar todas las columnas que lee el lector.
const COLS = {
  quini6: 'sorteo,fecha,tradicional,la_segunda,revancha,siempre_sale,trad_ganadores_6,trad_pozo_6,seg_ganadores_6,seg_pozo_6,rev_ganadores_6,rev_pozo_6,ss_aciertos,ss_ganadores,extra_ganadores,trad_ganadores_5,trad_premio_5,trad_ganadores_4,trad_premio_4,seg_ganadores_5,seg_premio_5,seg_ganadores_4,seg_premio_4,ss_premio,extra_premio',
  lotoplus: 'sorteo,fecha,numero_plus,tradicional,match,desquite,sale_o_sale,trad_ganadores_6,trad_pozo_6,match_ganadores_6,match_pozo_6,desq_ganadores_6,desq_pozo_6,sos_aciertos,sos_ganadores,trad_ganadores_5,trad_premio_5,trad_ganadores_4,trad_premio_4,match_ganadores_5,match_premio_5,match_ganadores_4,match_premio_4,sos_premio',
  telekino: 'sorteo,fecha,telekino,rekino,telekino_ganadores_15,telekino_premio_15,rekino_ganadores,rekino_premio_cu,telekino_ganadores_14,telekino_premio_14,telekino_ganadores_13,telekino_premio_13,telekino_ganadores_12,telekino_premio_12',
};
const comoCsv = (juego, f) => COLS[juego].split(',').map(c => f[c] ?? '').join(',');

test('Santa Fe (Quini 6 3424, con ganador): fila completa igual al histórico', () => {
  assert.equal(comoCsv('quini6', quini6.parsear(fuente('santafe-3424.html'), 3424)),
    '3424,08-11-2026,01 16 25 29 37 43,20 21 34 35 38 39,08 09 10 17 21 32,07 14 31 36 42 45,1,1852200529,0,2464399728,0,1691817840,5,266,937,17,3254275,924,17961,10,5532267,349,47555,1865834,213447');
});

test('Santa Fe (Quini 6 3435): vacantes y pozo oficial de La Segunda ($ 1.869.795.446,40)', () => {
  assert.equal(comoCsv('quini6', quini6.parsear(fuente('santafe-3435.html'), 3435)),
    '3435,16-12-2026,01 08 13 25 28 44,02 07 19 26 31 45,07 10 12 25 38 40,00 02 03 15 19 44,0,3300978290,0,1869795446,0,1553722776,5,13,1130,34,1306854,1614,8258,62,716661,2089,6381,30664506,176991');
});

test('Santa Fe: la página con otro sorteo elegido se rechaza; lee meses y sorteos del selector', () => {
  assert.throws(() => quini6.parsear(fuente('santafe-3435.html'), 3434), /muestra el sorteo 3435/);
  const st = quini6.estado(fuente('santafe-3424.html'));
  assert.deepEqual([st.mes, st.sorteo, st.meses.length, st.sorteos.includes(3430)], ['Noviembre 2026', 3424, 3, true]);
});

test('Ciudad (Loto Plus 3885, Match y Desquite con ganador): fila completa igual al histórico', () => {
  assert.equal(comoCsv('lotoplus', lotoplus.parsear(fuente('ciudad-3885.txt'), 3885)),
    '3885,23-05-2026,02,04 13 26 27 31 44,13 15 18 19 29 32,13 16 18 28 32 45,01 05 11 32 34 43,0,1836701021,1,8764520426,1,1042808341,5,6,9,1983460,427,8361,13,1373165,769,4643,7663368');
});

test('Ciudad (Loto Plus 3945): ganadores oficiales; sorteo que no está = null', () => {
  assert.equal(comoCsv('lotoplus', lotoplus.parsear(fuente('ciudad-3945.txt'), 3945)),
    '3945,19-12-2026,00,16 19 21 24 32 33,00 01 03 10 12 33,02 08 22 23 38 41,00 09 11 23 27 41,0,5143174797,0,3011075423,0,347985590,5,8,19,1314975,704,7098,12,2082044,602,8301,8044262');
  assert.equal(lotoplus.parsear(fuente('ciudad-3945.txt'), 3946), null);
  assert.throws(() => lotoplus.parsear('<html>otra cosa</html>', 3946), /formato inesperado/);
});

test('Ciudad: si los premios traen otros números o faltan, la fila queda pendiente ("?")', () => {
  const js = fuente('ciudad-3945.txt');
  const otros = js.replace(/(PREMIOS_DATA[\s\S]*?"Tradicional":\[)"16"/, '$1"17"');
  assert.notEqual(otros, js);
  assert.equal(lotoplus.parsear(otros, 3945).trad_ganadores_6, '?');
  const sinPremios = js.replace(/window\.PREMIOS_DATA = \[[\s\S]*?\];window/, 'window.PREMIOS_DATA = [];window');
  assert.equal(lotoplus.parsear(sinPremios, 3945).trad_ganadores_6, '?');
});

test('telekino.com.ar (2456, con ganador de 15): fila completa igual al histórico', () => {
  assert.equal(comoCsv('telekino', telekino.parsear(fuente('telekino-oficial-2456.txt'), 2456)),
    '2456,29/11/2026,01 04 06 07 08 09 12 13 14 15 19 21 23 24 25,01 02 04 06 07 10 12 13 14 15 16 19 20 21 22,1,1838447559,24,222740,24,601400,698,62418,7907,18896');
});

test('telekino.com.ar (2458, vacante): el pozo no se guarda como premio; otro sorteo se rechaza', () => {
  assert.equal(comoCsv('telekino', telekino.parsear(fuente('telekino-oficial-2458.txt'), 2458)),
    '2458,13/12/2026,01 02 06 09 10 11 12 15 17 18 19 20 22 23 24,01 02 05 07 08 11 12 13 15 16 18 20 22 23 24,0,,17,365999,16,1049962,610,83129,6839,25428');
  assert.throws(() => telekino.parsear(fuente('telekino-oficial-2458.txt'), 2457), /no muestra el sorteo 2457/);
});

// --- Controles de la tarea automática ---
import { revisarAtraso } from '../server/actualizar/controles.js';
const art = s => Date.parse(s + '-03:00'); // hora argentina

test('atraso: el sorteo que falta se reclama recién a las 10:00 del día siguiente (hora argentina)', () => {
  const q = [{ sorteo: '3435', fecha: '16-12-2026', trad_ganadores_6: '0', seg_ganadores_6: '0', rev_ganadores_6: '0' }];
  assert.deepEqual(revisarAtraso('quini6', q, art('2026-12-20T23:50:00')), []);   // domingo a la noche: todavía no
  assert.deepEqual(revisarAtraso('quini6', q, art('2026-12-21T09:59:00')), []);
  assert.match(revisarAtraso('quini6', q, art('2026-12-21T10:01:00'))[0], /falta el sorteo del 20\/12/);
  const tk = [{ sorteo: '2458', fecha: '13/12/2026', telekino_ganadores_15: '0' }];
  assert.match(revisarAtraso('telekino', tk, art('2026-12-21T11:00:00'))[0], /falta el sorteo del 20\/12/);
  assert.deepEqual(revisarAtraso('telekino', tk, art('2026-12-19T11:00:00')), []);
});

test('atraso: un sorteo guardado sin ganadores se reclama al día siguiente', () => {
  const l = [{ sorteo: '3945', fecha: '19-12-2026', trad_ganadores_6: '?', match_ganadores_6: '?', desq_ganadores_6: '?' }];
  assert.deepEqual(revisarAtraso('lotoplus', l, art('2026-12-19T23:50:00')), []);
  assert.match(revisarAtraso('lotoplus', l, art('2026-12-20T11:00:00')).join(), /3945 .* sin ganadores/);
});

// --- Revisión adversarial de las fuentes oficiales (cada test reproduce un hallazgo) ---
const sf35 = () => fuente('santafe-3435.html');
// Celda de ganadores (la 3ª de cada renglón de premios): se vacía la que cumple `cual(i)`.
const vaciarGanadores = (html, cual) => { let i = 0; return html.replace(/(<td[^>]*tdpremios25[^>]*>[\d.,]+<\/td><td[^>]*tdpremios25[^>]*>)(VACANTE\*?|[\d.]+)(<\/td>)/g, (m, a, b, c) => (cual(i++) ? a + c : m)); };

test('A1: Quini, celdas de ganadores vacías no se leen como "2" o "3" (el rótulo del renglón siguiente)', () => {
  const todas = quini6.parsear(vaciarGanadores(sf35(), () => true).replace(/(tdganadores[^>]*>)[\d.,]+</g, '$1<'), 3435);
  assert.equal(todas.trad_ganadores_6, '?');
  assert.equal(todas.trad_ganadores_5 ?? '', '');
  const soloPrimera = quini6.parsear(vaciarGanadores(sf35(), i => i === 0), 3435);
  assert.equal(soloPrimera.trad_ganadores_6, '?');
  const segunda = quini6.parsear(vaciarGanadores(sf35(), i => i === 1), 3435);
  assert.deepEqual([segunda.trad_ganadores_5, segunda.trad_premio_5], ['', '']);
});

test('A2: Quini, si la página no marca el mes elegido no se inventa la fecha; el extracto tiene que ser del sorteo pedido', () => {
  assert.throws(() => quini6.parsear(fuente('santafe-3424.html').replace('<option value="Noviembre 2026" selected="selected">', '<option value="Noviembre 2026">'), 3424), /fecha|día/);
  assert.throws(() => quini6.parsear(sf35().replace(/param_ID_sor=4003435/g, 'param_ID_sor=4003434'), 3435), /extracto/);
});

test('A3: Loto, ceros de relleno o premio 0 con ganadores no se guardan como dato', () => {
  const js = fuente('ciudad-3945.txt');
  const ceros = js.replace(/"ganadores":(?:"VACANTE"|\d+),"premio_unid":[\d.]+/g, '"ganadores":0,"premio_unid":0');
  assert.equal(lotoplus.parsear(ceros, 3945).trad_ganadores_6, '?'); // el Sale o Sale nunca queda vacante
  const sinPremio = js.replace('"ganadores":19,"premio_unid":1314975.3157894737', '"ganadores":19,"premio_unid":0');
  assert.equal(lotoplus.parsear(sinPremio, 3945).trad_premio_5, '');
});

test('A4: Telekino sin ganadores de Rekino queda pendiente (el Rekino nunca queda vacante)', () => {
  const t = fuente('telekino-oficial-2458.txt').replace(/14 ACIERTOS\t17\t\$ 365\.999/, '15 ACIERTOS\tVACANTE\t$ 90.000.000');
  assert.equal(telekino.parsear(t, 2458).telekino_ganadores_15, '?');
});

import { conNavegador } from '../server/actualizar/comun.js';
test('B1: si el navegador no arranca, el error se informa (no tira abajo el proceso)', async () => {
  const antes = process.env.CHROME;
  process.env.CHROME = tmpdir(); // existe pero no se puede ejecutar
  try { await assert.rejects(conNavegador(async () => 1), /navegador/); } finally { if (antes === undefined) delete process.env.CHROME; else process.env.CHROME = antes; }
});

test('B2: Quini, si el sorteo siguiente ya no figura (más de 3 meses sin actualizar) es un error, no "sin novedades"', async () => {
  const s = { maximo: 3435, ir: async () => null };
  await assert.rejects(quini6.nuevos(3370, s), /3371/);
  assert.deepEqual(await quini6.nuevos(3435, s), { filas: [], avisos: [] }); // al día: nada nuevo, sin error
});

test('B3/B7: Telekino, un hueco es error; un sorteo que no se pudo leer no descarta los anteriores', async () => {
  const pag = { sorteos: [2458, 2457, 2456, 2455, 2454, 2453, 2452], textos: new Map(), fallas: new Map() };
  await assert.rejects(telekino.nuevos(2440, async () => pag), /2441/);
  const pag2 = { ...pag, textos: new Map([[2456, fuente('telekino-oficial-2456.txt')]]), fallas: new Map([[2457, 'no se mostró']]) };
  const r = await telekino.nuevos(2455, async () => pag2);
  assert.deepEqual(r.filas.map(f => f.sorteo), [2456]);
  assert.match(r.avisos.join(), /2457/);
});

test('B4: un error al reintentar ganadores se informa como aviso', async () => {
  const d = dirTk();
  const r = await completarHistorial(d, 'telekino', { ganadores: async () => { throw new Error('fuente caída'); } });
  assert.match(r.avisos.join(), /fuente caída/);
});

// --- Corrección del histórico con la fuente oficial ---
import { corregirHistorial } from '../server/actualizar/corregir.js';
test('corregir: pisa con el valor oficial, respeta filas con otros números y guarda una copia que no se rota', async () => {
  const d = mkdtempSync(join(tmpdir(), 'loter-'));
  const cab = 'sorteo,fecha,telekino,rekino,telekino_ganadores_15,telekino_premio_15,rekino_ganadores,rekino_premio_cu,telekino_ganadores_14,telekino_premio_14';
  const n15 = '01 02 03 04 05 06 07 08 09 10 11 12 13 14 15', otros = '02 03 04 05 06 07 08 09 10 11 12 13 14 15 16';
  const original = `${cab}\n3,15/12/2026,${n15},${n15},I,,,,5,999\n2,08/12/2026,${n15},${n15},0,,3,100,,\n1,01/12/2026,${n15},${n15},0,,3,100,,\n`;
  writeFileSync(join(d, 'telekino.csv'), original);
  const of = {
    3: { sorteo: 3, fecha: '15/12/2026', telekino: n15, rekino: n15, telekino_ganadores_15: '0', telekino_premio_15: '', rekino_ganadores: '7', rekino_premio_cu: '200', telekino_ganadores_14: '0', telekino_premio_14: '' },
    2: { sorteo: 2, fecha: '08/12/2026', telekino: otros, rekino: n15, telekino_ganadores_15: '1', rekino_ganadores: '9' },
  };
  const lector = { oficial: async n => of[n] ?? null };
  const prueba = await corregirHistorial(d, 'telekino', { lector });
  assert.equal(readFileSync(join(d, 'telekino.csv'), 'utf8'), original); // sin --aplicar no escribe
  assert.equal(prueba.revisados, 2);
  const r = await corregirHistorial(d, 'telekino', { lector, aplicar: true });
  assert.deepEqual(r.cambios.map(c => `${c.sorteo}.${c.col}=${c.despues}`),
    ['3.telekino_ganadores_15=0', '3.rekino_ganadores=7', '3.rekino_premio_cu=200', '3.telekino_ganadores_14=0', '3.telekino_premio_14=']);
  assert.match(r.distintos.join(), /^2: telekino/);
  const fin = readFileSync(join(d, 'telekino.csv'), 'utf8').split('\n');
  assert.equal(fin[1], `3,15/12/2026,${n15},${n15},0,,7,200,0,`);
  assert.equal(fin[2], `2,08/12/2026,${n15},${n15},0,,3,100,,`); // números distintos: no se toca
  assert.equal(readFileSync(join(d, 'respaldo', 'antes-de-oficiales-telekino.csv'), 'utf8'), original);
});

// --- Modo de las noches de sorteo (cli.js --si-corresponde) ---
import { spawnSync } from 'node:child_process';
test('--si-corresponde: con todo al día no consulta ninguna página y sale bien', () => {
  const d = mkdtempSync(join(tmpdir(), 'loter-'));
  // Último sorteo en el futuro lejano: ningún resultado esperado todavía. Sin red: si intentara buscar, fallaría.
  for (const j of ['quini6', 'lotoplus', 'telekino']) {
    const original = readFileSync(new URL(`../data/${j}.csv`, import.meta.url), 'utf8').split('\n');
    const sep = j === 'telekino' ? '/' : '-';
    original[1] = original[1].replace(/^(\d+),\d\d[-/]\d\d[-/]\d{4}/, `$1,31${sep}12${sep}2098`);
    writeFileSync(join(d, j + '.csv'), original.slice(0, 2).join('\n') + '\n');
  }
  const r = spawnSync(process.execPath, ['server/actualizar/cli.js', d, '--si-corresponde'], { cwd: new URL('..', import.meta.url), encoding: 'utf8', env: { ...process.env, CHROME: 'no-existe' } });
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /Nada para buscar ahora/);
});

test('S1b: el control de atraso con una fecha ilegible avisa en vez de colgarse', () => {
  const codigo = `import('./server/actualizar/controles.js').then(C => console.log(JSON.stringify(C.revisarAtraso('quini6', [{ sorteo: '1', fecha: '16-12' }]))))`;
  const r = spawnSync(process.execPath, ['-e', codigo], { cwd: new URL('..', import.meta.url), encoding: 'utf8', timeout: 5000 });
  assert.equal(r.signal, null, 'se colgó');
  assert.match(r.stdout, /fecha ilegible/);
});
