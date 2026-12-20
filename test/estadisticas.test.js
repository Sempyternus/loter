// Estadísticas: valores verificados contra los Excel de referencia (excel/*.xlsx, datos al 16/12/2026).
// Si cambian los CSV de data/, estos números cambian: actualizar solo después de re-verificar.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parsearCsv } from '../public/js/datos.js';
import * as E from '../public/js/estadisticas.js';

const cargar = j => parsearCsv(readFileSync(new URL(`../data/${j}.csv`, import.meta.url), 'utf8'), j)
  .filter(s => s.fecha <= (j === 'telekino' ? '2026-12-13' : '2026-12-16')); // mismo corte que los Excel

test('chi-cuadrado: estadístico y p-valor como scipy', () => {
  const c = E.chiCuadrado([10, 20, 30]);
  assert.equal(c.x2, 10);
  assert.ok(Math.abs(c.p - 0.006737947) < 1e-6); // scipy.stats.chisquare([10,20,30]).pvalue
});

for (const [j, chi, raras, vacantes, ganadores, mas] of [
  ['quini6', 37.1, 94, [97, 90, 91], [8, 15, 14], [8, 67]],
  // Loto Plus: Desquite de 3841-3844 estaba sin dato; la Lotería de la Ciudad dice 3 vacantes y 1 ganador (3843). 20/12/2026.
  ['lotoplus', 26.2, 107, [104, 103, 101], [1, 2, 4], null],
  ['telekino', 14.2, 33, [39], [11], null],
]) {
  test(`${j}: coincide con el Excel de referencia`, () => {
    const s = cargar(j);
    const r = E.resumen(j, s);
    assert.equal(r.chi.x2.toFixed(1), chi.toFixed(1));
    assert.equal(r.azar, true);
    assert.equal(E.jugadasRaras(j, s).length, raras);
    const pm = E.premiosMayores(j, s);
    assert.deepEqual(pm.map(m => m.vacantes), vacantes);
    assert.deepEqual(pm.map(m => m.conGanador.length), ganadores);
    if (mas) {
      const top = E.frecuencias(j, s).filas.sort((a, b) => b.total - a.total)[0];
      assert.deepEqual([top.numero, top.total], mas);
    }
  });
}

test('atraso: 0 si salió en el último sorteo de la modalidad de referencia', () => {
  const s = cargar('quini6');
  const f = E.frecuencias('quini6', s).filas;
  for (const n of s[0].tradicional) assert.equal(f.find(x => x.numero === n).atraso, 0);
});

// --- Ganadores por nivel (columnas de niveles menores) ---
import { ganadoresPorNivel } from '../public/js/estadisticas.js';

test('ganadoresPorNivel: promedios, mínimo y máximo; ignora sin dato y premios de niveles sin ganadores', () => {
  const s = [
    { trad_ganadores_5: '10', trad_premio_5: '1000', trad_ganadores_4: '500', trad_premio_4: '20', ss_aciertos: '6', ss_ganadores: '2', ss_premio: '300' },
    { trad_ganadores_5: '30', trad_premio_5: '3000', trad_ganadores_4: '?', trad_premio_4: '', ss_aciertos: '5', ss_ganadores: '40', ss_premio: '' },
    { trad_ganadores_5: '0', trad_premio_5: '999', trad_ganadores_4: '', trad_premio_4: '', ss_aciertos: '6', ss_ganadores: '4', ss_premio: '100' },
  ];
  const n = ganadoresPorNivel('quini6', s);
  const t5 = n.find(x => x.modalidad === 'Tradicional' && x.nivel === 5);
  assert.deepEqual(t5, { modalidad: 'Tradicional', nivel: 5, con: 3, ganadores: { prom: 40 / 3, min: 0, max: 30 }, premio: { prom: 2000, min: 1000, max: 3000 } });
  assert.deepEqual(n.find(x => x.modalidad === 'Tradicional' && x.nivel === 4).ganadores, { prom: 500, min: 500, max: 500 });
  const ss6 = n.find(x => x.modalidad === 'Siempre Sale' && x.nivel === 6);
  assert.deepEqual([ss6.con, ss6.ganadores.prom, ss6.premio.prom], [2, 3, 200]);
  assert.equal(n.find(x => x.modalidad === 'Siempre Sale' && x.nivel === 5).premio, null);
  assert.equal(n.some(x => x.modalidad === 'La Segunda'), false); // sin datos: no aparece
});

test('ganadoresPorNivel con los datos reales: más ganadores y menor premio en los niveles bajos', async () => {
  for (const [j, mod, alto, bajo] of [['quini6', 'Tradicional', 5, 4], ['lotoplus', 'Match', 5, 4], ['telekino', 'Telekino', 13, 12]]) {
    const n = ganadoresPorNivel(j, await cargar(j));
    const a = n.find(x => x.modalidad === mod && x.nivel === alto), b = n.find(x => x.modalidad === mod && x.nivel === bajo);
    assert.ok(a.con > 40 && b.ganadores.prom > a.ganadores.prom && b.premio.prom < a.premio.prom, j);
  }
});
