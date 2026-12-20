// Busca sorteos nuevos de los tres juegos desde la línea de comandos (lo usa la tarea automática de GitHub).
// Uso: node server/actualizar/cli.js [carpeta de datos]   (por defecto ./data)
// Si falla un juego, los otros se guardan igual. Sale con código 1 si algún juego falló o quedó atrasado,
// para que la tarea se marque en rojo y GitHub avise por mail. El resumen queda en la página de la tarea.
import { appendFileSync } from 'node:fs';
import { join } from 'node:path';
import { actualizarTodo, leerCsv } from './index.js';
import { revisarAtraso } from './controles.js';

const dir = process.argv[2] || 'data';
const juegos = await actualizarTodo(dir);
const renglones = [];
for (const j of juegos) {
  const estado = !j.ok ? 'ERROR' : j.nuevos.length ? `nuevos: ${j.nuevos.join(', ')}` : 'sin sorteos nuevos';
  renglones.push(`${j.juego}: ${estado}${j.completados.length ? ` · ganadores completados: ${j.completados.join(', ')}` : ''}`);
  for (const a of j.avisos) renglones.push(`  aviso: ${a}`);
}
const problemas = [];
for (const j of juegos) {
  if (!j.ok) problemas.push(`${j.juego}: ${j.avisos.join(' / ')}`);
  try { problemas.push(...revisarAtraso(j.juego, (await leerCsv(join(dir, j.juego + '.csv'))).filas)); } catch (e) { problemas.push(`${j.juego}: no se pudo revisar el archivo (${e.message})`); }
}
if (problemas.length) renglones.push('', 'PROBLEMAS:', ...problemas.map(p => `  ${p}`));
console.log(renglones.join('\n'));
if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `### Actualización de sorteos\n\n\`\`\`\n${renglones.join('\n')}\n\`\`\`\n`);
for (const p of problemas) if (process.env.GITHUB_ACTIONS) console.log(`::error::${p}`);
if (problemas.length) process.exitCode = 1;
