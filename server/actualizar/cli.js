// Busca sorteos nuevos desde la línea de comandos (lo usa la tarea automática de GitHub).
// Uso: node server/actualizar/cli.js [carpeta de datos] [--si-corresponde]   (por defecto ./data)
//   Normal: busca en los tres juegos. Si alguno falla o quedó atrasado sale con código 1, para que la tarea se
//   marque en rojo y GitHub avise por mail (los otros juegos se guardan igual).
//   --si-corresponde (corridas de las noches de sorteo, cada 15 min): busca solo los juegos a los que les falta el
//   sorteo de esa noche (desde la hora del sorteo + espera y hasta 6 h después, ver public/js/agenda.js) o cuyo
//   último sorteo sigue sin ganadores esa noche; si no hay nada que buscar, no consulta ninguna página. No marca en rojo: eso lo hace la corrida
//   normal de las 11:00, así un problema de una noche no manda un mail cada 15 minutos.
import { appendFileSync } from 'node:fs';
import { join } from 'node:path';
import { actualizarTodo, leerCsv, pendiente, LECTORES } from './index.js';
import { revisarAtraso } from './controles.js';
import { buscarAhora, enVentana } from '../../public/js/agenda.js';

const args = process.argv.slice(2);
const dir = args.find(a => !a.startsWith('--')) || 'data';
const siCorresponde = args.includes('--si-corresponde');
const iso = f => f.split(/[-/]/).reverse().join('-');
const leer = async j => (await leerCsv(join(dir, j + '.csv'))).filas;

let elegidos = Object.keys(LECTORES);
const renglones = [];
if (siCorresponde) {
  elegidos = [];
  for (const j of Object.keys(LECTORES)) {
    const filas = await leer(j);
    // Falta un sorteo dentro de su ventana (hora del sorteo + espera, hasta 6 h), o el último sigue sin ganadores esa
    // misma noche. Lo que quede pendiente después lo retoma la corrida completa de las 11:00.
    const u = filas[0] && iso(filas[0].fecha);
    if (!u || buscarAhora(j, u) || (pendiente(j, filas[0]) && enVentana(j, u))) elegidos.push(j);
  }
  renglones.push(elegidos.length ? `Juegos con resultado esperado o pendiente: ${elegidos.join(', ')}` : 'Nada para buscar ahora (ningún sorteo pendiente).');
}

const juegos = elegidos.length ? await actualizarTodo(dir, elegidos) : [];
for (const j of juegos) {
  const estado = !j.ok ? 'ERROR' : j.nuevos.length ? `nuevos: ${j.nuevos.join(', ')}` : 'sin sorteos nuevos';
  renglones.push(`${j.juego}: ${estado}${j.completados.length ? ` · ganadores completados: ${j.completados.join(', ')}` : ''}`);
  for (const a of j.avisos) renglones.push(`  aviso: ${a}`);
}
const problemas = [];
for (const j of juegos) {
  if (!j.ok) problemas.push(`${j.juego}: ${j.avisos.join(' / ')}`);
  try { problemas.push(...revisarAtraso(j.juego, await leer(j.juego))); } catch (e) { problemas.push(`${j.juego}: no se pudo revisar el archivo (${e.message})`); }
}
if (problemas.length) renglones.push('', siCorresponde ? 'PROBLEMAS (se informan en la corrida de las 11:00):' : 'PROBLEMAS:', ...problemas.map(p => `  ${p}`));
console.log(renglones.join('\n'));
if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `### Actualización de sorteos\n\n\`\`\`\n${renglones.join('\n')}\n\`\`\`\n`);
if (!siCorresponde) {
  for (const p of problemas) if (process.env.GITHUB_ACTIONS) console.log(`::error::${p}`);
  if (problemas.length) process.exitCode = 1;
}
