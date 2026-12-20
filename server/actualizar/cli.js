// Busca sorteos nuevos de los tres juegos desde la línea de comandos (lo usa la tarea automática de GitHub).
// Uso: node server/actualizar/cli.js [carpeta de datos]   (por defecto ./data)
// Sale con código 1 solo si fallaron los tres juegos (así la tarea avisa); si falla uno, los otros se guardan igual.
import { actualizarTodo } from './index.js';

const juegos = await actualizarTodo(process.argv[2] || 'data');
for (const j of juegos) {
  const estado = !j.ok ? 'ERROR' : j.nuevos.length ? `nuevos: ${j.nuevos.join(', ')}` : 'sin sorteos nuevos';
  console.log(`${j.juego}: ${estado}${j.completados.length ? ` · ganadores completados: ${j.completados.join(', ')}` : ''}`);
  for (const a of j.avisos) console.log(`  aviso: ${a}`);
}
if (juegos.every(j => !j.ok)) process.exitCode = 1;
