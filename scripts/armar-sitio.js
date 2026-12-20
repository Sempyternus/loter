// Arma la carpeta sitio/ para publicar como sitio estático: copia public/ y los tres CSV de data/.
// Uso: node scripts/armar-sitio.js   (lo corre la tarea automática de GitHub antes de publicar)
import { cpSync, rmSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const raiz = join(import.meta.dirname, '..');
const sitio = join(raiz, 'sitio');
rmSync(sitio, { recursive: true, force: true });
cpSync(join(raiz, 'public'), sitio, { recursive: true });
mkdirSync(join(sitio, 'data'));
for (const j of ['quini6', 'lotoplus', 'telekino']) cpSync(join(raiz, 'data', `${j}.csv`), join(sitio, 'data', `${j}.csv`));

// Versión nueva en cada publicación: el celular descarta lo guardado de la versión anterior.
const sw = join(sitio, 'sw.js');
writeFileSync(sw, readFileSync(sw, 'utf8').replaceAll('__VERSION__', new Date().toISOString()));
console.log('Sitio armado en', sitio);
