// Agenda de sorteos: cuándo buscar resultados nuevos (hora argentina).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { estado, proximoIntento, faltaResultado, cuandoTexto } from '../public/js/agenda.js';

const art = s => Date.parse(s + '-03:00');

test('Quini (dom 21:15): espera hasta las 21:45, busca hasta las 03:15 y después espera el miércoles', () => {
  // Último cargado: miércoles 16/12. Próximo: domingo 20/12.
  assert.deepEqual([estado('quini6', '2026-12-16', art('2026-12-20T21:44:00')).accion, estado('quini6', '2026-12-16', art('2026-12-20T21:44:00')).cuando], ['esperar', art('2026-12-20T21:45:00')]);
  assert.equal(estado('quini6', '2026-12-16', art('2026-12-20T21:45:00')).accion, 'buscar');
  assert.equal(estado('quini6', '2026-12-16', art('2026-12-21T03:15:00')).accion, 'buscar');
  const pasado = estado('quini6', '2026-12-16', art('2026-12-21T03:16:00'));
  assert.deepEqual([pasado.accion, pasado.fecha, pasado.cuando], ['esperar', '2026-12-23', art('2026-12-23T21:45:00')]);
});

test('si se perdió un sorteo, la noche del siguiente se busca igual (no queda trabado en el viejo)', () => {
  // Datos hasta el 13/12: faltan el 16 y el 20. El 20 a las 22:00 hay que buscar.
  const e = estado('quini6', '2026-12-13', art('2026-12-20T22:00:00'));
  assert.deepEqual([e.accion, e.fecha], ['buscar', '2026-12-20']);
});

test('Telekino (dom 16:30) y Loto (sáb 22:00): horarios propios; el plan toma el más cercano', () => {
  const ahora = art('2026-12-20T12:00:00'); // domingo al mediodía
  const plan = proximoIntento({ quini6: '2026-12-16', lotoplus: '2026-12-19', telekino: '2026-12-13' }, ahora);
  assert.deepEqual(plan, { cuando: art('2026-12-20T17:00:00'), juegos: ['telekino'] });
  const ya = proximoIntento({ quini6: '2026-12-16', lotoplus: '2026-12-16', telekino: '2026-12-20' }, art('2026-12-20T00:10:00'));
  assert.deepEqual(ya.juegos, ['lotoplus']); // sábado 19/12 22:00 + 30 min ya pasó y falta
});

test('la espera ("x minutos") se puede cambiar', () => {
  assert.equal(estado('lotoplus', '2026-12-19', art('2026-12-23T22:10:00'), { espera: 5 }).accion, 'buscar');
  assert.equal(estado('lotoplus', '2026-12-19', art('2026-12-23T22:10:00')).accion, 'esperar');
});

test('tarea de GitHub: busca solo si ya debería haber un resultado que falta', () => {
  assert.equal(faltaResultado('telekino', '2026-12-13', art('2026-12-20T16:59:00')), false);
  assert.equal(faltaResultado('telekino', '2026-12-13', art('2026-12-20T17:00:00')), true);
  assert.equal(faltaResultado('telekino', '2026-12-20', art('2026-12-21T11:00:00')), false);
  assert.equal(faltaResultado('quini6', '2026-12-13', art('2026-12-25T11:00:00')), true); // atrasado: sin límite de ventana
});

test('texto del próximo intento en hora argentina', () => {
  const ahora = art('2026-12-20T12:00:00');
  assert.equal(cuandoTexto(art('2026-12-20T21:45:00'), ahora), 'hoy 21:45');
  assert.equal(cuandoTexto(art('2026-12-21T00:10:00'), ahora), 'mañana 00:10');
  assert.equal(cuandoTexto(art('2026-12-23T21:45:00'), ahora), 'miércoles 23/12 21:45');
});

// --- Revisión adversarial (cada test reproduce un hallazgo) ---
import { spawnSync } from 'node:child_process';
test('S1: una fecha ilegible no cuelga el cálculo (se resuelve en menos de 5 s)', () => {
  const codigo = `import('./public/js/agenda.js').then(A => { console.log(JSON.stringify([A.estado('quini6', 'abc'), A.faltaResultado('quini6', 'undefined-02-01'), A.proximoIntento({ quini6: 'abc', telekino: '2026-12-13' }, Date.parse('2026-12-20T12:00:00-03:00'))])); })`;
  const r = spawnSync(process.execPath, ['-e', codigo], { cwd: new URL('..', import.meta.url), encoding: 'utf8', timeout: 5000 });
  assert.equal(r.signal, null, 'se colgó');
  const [e, falta, plan] = JSON.parse(r.stdout);
  assert.equal(e, null);
  assert.equal(falta, true); // la tarea busca igual: el error de fecha aparece al validar
  assert.deepEqual(plan.juegos, ['telekino']);
});

test('S2: un último sorteo muy viejo no rompe el plan', () => {
  const ahora = art('2026-12-20T12:00:00');
  assert.deepEqual(proximoIntento({ quini6: '2022-01-01' }, ahora), { cuando: art('2026-12-20T21:45:00'), juegos: ['quini6'] });
  assert.equal(estado('quini6', '1926-12-25', ahora).accion, 'esperar');
});

test('S5: en las noches de sorteo, la tarea busca solo dentro de la ventana del sorteo (no por un sorteo viejo que nunca llegó)', async () => {
  const { buscarAhora } = await import('../public/js/agenda.js');
  assert.equal(buscarAhora('telekino', '2026-12-13', art('2026-12-20T17:00:00')), true);
  assert.equal(buscarAhora('telekino', '2026-12-13', art('2026-12-20T23:00:00')), false); // pasó la ventana de 6 h
  assert.equal(buscarAhora('telekino', '2026-12-13', art('2026-12-23T22:00:00')), false); // miércoles: no es noche de Telekino
});
