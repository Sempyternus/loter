// Servidor sin dependencias: sirve public/, los CSV de data/ y la API.
// Uso: npm start  →  abrir en el celular la dirección "Red local" que imprime.
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { networkInterfaces } from 'node:os';
import { extname, join, resolve } from 'node:path';
import { actualizarTodo } from './server/actualizar/index.js';

// Opcional: node server.js <carpeta-de-datos> <puerto> (para pruebas sin tocar data/).
const [, , ARG_DATA, ARG_PORT] = process.argv;
const PORT = Number(ARG_PORT || process.env.PORT) || 8080;
const RAIZ = import.meta.dirname;
const PUBLIC = resolve(RAIZ, 'public');
const DATA = ARG_DATA || process.env.LOTER_DATA ? resolve(ARG_DATA || process.env.LOTER_DATA) : join(RAIZ, 'data');
const TIPOS = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.csv': 'text/csv; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.webmanifest': 'application/manifest+json',
};

function json(res, codigo, obj) {
  res.writeHead(codigo, { 'Content-Type': TIPOS['.json'] });
  res.end(JSON.stringify(obj));
}

async function api(req, res, ruta) {
  // La app pregunta esto al abrir para saber que puede buscar sorteos ella misma (en el sitio publicado no existe).
  if (ruta === '/api/estado' && req.method === 'GET') return json(res, 200, { ok: true, local: true });
  if (ruta === '/api/actualizar' && req.method === 'POST') {
    // ?juegos=quini6,telekino: solo esos (la búsqueda automática pide solo los que tienen un sorteo pendiente).
    const pedidos = new URL(req.url, 'http://x').searchParams.get('juegos')?.split(',').filter(j => ['quini6', 'lotoplus', 'telekino'].includes(j));
    return json(res, 200, { ok: true, juegos: await actualizarTodo(DATA, pedidos?.length ? pedidos : undefined) });
  }
  json(res, 404, { ok: false, mensaje: 'Ruta inexistente' });
}

http.createServer(async (req, res) => {
  const ruta = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (ruta.startsWith('/api/')) return api(req, res, ruta).catch(e => json(res, 500, { ok: false, mensaje: e.message }));
  // Solo estos tres CSV salen de data/; el resto, de public/ sin salir de la carpeta.
  const csv = ruta.match(/^\/data\/(quini6|lotoplus|telekino)\.csv$/);
  const archivo = csv ? join(DATA, csv[1] + '.csv') : resolve(PUBLIC, '.' + (ruta === '/' ? '/index.html' : ruta));
  if (!csv && !archivo.startsWith(PUBLIC)) return json(res, 403, { ok: false, mensaje: 'Prohibido' });
  try {
    const cuerpo = await readFile(archivo);
    res.writeHead(200, { 'Content-Type': TIPOS[extname(archivo)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
    res.end(cuerpo);
  } catch {
    json(res, 404, { ok: false, mensaje: 'No encontrado' });
  }
}).listen(PORT, '0.0.0.0', () => {
  console.log(`En esta PC:  http://localhost:${PORT}`);
  for (const red of Object.values(networkInterfaces()).flat()) {
    if (red.family === 'IPv4' && !red.internal) console.log(`Red local:   http://${red.address}:${PORT}  (celular en el mismo wifi)`);
  }
});
