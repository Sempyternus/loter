// Utilidades compartidas por los lectores de las fuentes oficiales: descarga, texto, números, montos
// y un navegador sin pantalla para las páginas que se arman en el navegador (Telekino).
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export const UA = 'Mozilla/5.0 (compatible; Loter/1.0; app no oficial de resultados)';

// Descarga con tiempo límite. Devuelve null si la página no existe (404).
export async function descargar(url, { ms = 20000 } = {}) {
  const r = await fetch(url, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(ms) });
  if (r.status === 404) return null;
  if (!r.ok) throw new Error(`${new URL(url).host} respondió ${r.status}`);
  return r.text();
}

export const aTexto = html => html
  .replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ').replace(/<!\[CDATA\[|\]\]>/g, ' ').replace(/<[^>]+>/g, ' ')
  .replace(/&nbsp;|&#160;/g, ' ').replace(/&deg;|&#176;/g, '°').replace(/\s+/g, ' ');

// "13 - 22 - 23" → '13 22 23' (siempre 2 dígitos). Devuelve null si no son `cant` números válidos.
export function numeros(txt, cant, min, max) {
  const n = (txt.match(/\d+/g) || []).map(Number);
  if (n.length !== cant || new Set(n).size !== cant || n.some(x => x < min || x > max)) return null;
  return n.sort((a, b) => a - b).map(x => String(x).padStart(2, '0')).join(' ');
}

// "$ 3.300.978.290" o "1.306.854,50" → '3300978290' (parte entera). Si los puntos de miles están mal
// devuelve '' para no guardar un monto falso. La coma solo se acepta como decimal (1 o 2 dígitos).
export function monto(s) {
  const limpio = (s || '').replace(/[^\d.,]/g, '').replace(/[.,]+$/, '');
  const [ent, dec, ...resto] = limpio.split(',');
  if (resto.length || (dec !== undefined && !/^\d{1,2}$/.test(dec))) return '';
  return /^\d{1,3}(\.\d{3})*$|^\d+$/.test(ent) ? ent.replace(/\./g, '') : '';
}

// "Vacante" → '0'; "1.130" → '1130'; cualquier otra cosa → null (no se inventa una cantidad).
export const cantidad = s => (/vacante/i.test(s ?? '') ? '0' : /^\d{1,3}(\.\d{3})*$|^\d+$/.test(String(s ?? '').trim()) ? String(s).replace(/\D/g, '') : null);

export const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

// Navegador sin pantalla (Chrome o Edge) manejado por su canal de control (CDP), sin dependencias.
// fn recibe { ir(url), evaluar(expresion) } y lo que devuelva fn es el resultado. El navegador se cierra siempre.
const NAVEGADORES = [
  '/usr/bin/google-chrome', '/usr/bin/chromium-browser', '/usr/bin/chromium',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
];
export async function conNavegador(fn, { ms = 90000 } = {}) {
  const ruta = [process.env.CHROME, ...NAVEGADORES].find(p => p && existsSync(p));
  if (!ruta) throw new Error('no hay un navegador Chrome o Edge para leer la página');
  const perfil = mkdtempSync(join(tmpdir(), 'loter-nav-'));
  const espera = t => new Promise(r => setTimeout(r, t));
  const conLimite = (url, t = 5000) => fetch(url, { signal: AbortSignal.timeout(t) });
  // Puerto 0: el navegador elige uno libre y lo anota en su carpeta (DevToolsActivePort); así no se choca con otro.
  // En Linux (servidores de GitHub) Chrome necesita --no-sandbox; en Windows y Mac se deja su protección.
  const args = ['--headless=new', '--disable-gpu', '--remote-debugging-port=0', `--user-data-dir=${perfil}`,
    ...(process.platform === 'linux' ? ['--no-sandbox'] : []), 'about:blank'];
  // Ojo: en Windows, Edge cierra el proceso que lo lanzó y sigue en otros; por eso el cierre de `proc` no es un error.
  let fallo = null, terminado = false, base = null, ws = null, reloj;
  const proc = spawn(ruta, args, { stdio: 'ignore' });
  proc.once('error', e => { fallo = new Error(`el navegador no arrancó (${e.code || e.message})`); });
  const fin = new Promise(r => proc.once('close', () => { terminado = true; r(); }));
  // Límite total desde el arranque: nada puede quedar esperando para siempre.
  const limite = new Promise((_, mal) => { reloj = setTimeout(() => mal(new Error('la página tardó demasiado')), ms); });
  try {
    return await Promise.race([limite, (async () => {
      let pag;
      for (let i = 0; i < 100 && !pag; i++) {
        if (fallo) throw fallo;
        await espera(200);
        try {
          const puerto = Number(readFileSync(join(perfil, 'DevToolsActivePort'), 'utf8').split('\n')[0]);
          base = `http://127.0.0.1:${puerto}`;
          pag = (await (await conLimite(`${base}/json`)).json()).find(t => t.type === 'page');
        } catch { /* todavía arrancando */ }
      }
      if (!pag) throw fallo ?? new Error('el navegador sin pantalla no arrancó');
      ws = new WebSocket(pag.webSocketDebuggerUrl);
      await new Promise((ok, mal) => { ws.onopen = ok; ws.onerror = () => mal(new Error('no se pudo conectar con el navegador')); });
      let id = 0;
      const pend = new Map();
      ws.onmessage = e => { const m = JSON.parse(e.data); pend.get(m.id)?.(m); pend.delete(m.id); };
      // Si el navegador se cae, los pedidos pendientes fallan enseguida (no esperan al límite).
      ws.onclose = () => { for (const r of pend.values()) r({ error: { message: 'el navegador se cerró' } }); pend.clear(); };
      const cdp = (method, params = {}) => new Promise((ok, mal) => {
        if (ws.readyState !== WebSocket.OPEN) return mal(new Error('el navegador se cerró'));
        pend.set(++id, m => (m.error ? mal(new Error(m.error.message)) : ok(m.result)));
        ws.send(JSON.stringify({ id, method, params }));
      });
      return fn({
        ir: url => cdp('Page.navigate', { url }),
        evaluar: async expresion => (await cdp('Runtime.evaluate', { expression: expresion, awaitPromise: true, returnByValue: true })).result?.value,
      });
    })()]);
  } finally {
    clearTimeout(reloj);
    try { ws?.close(); } catch { /* ya cerrado */ }
    let cerrado = false;
    if (base) {
      try { // cerrar el navegador entero (con sus procesos hijos) por el canal de control
        const { webSocketDebuggerUrl } = await (await conLimite(`${base}/json/version`, 3000)).json();
        const b = new WebSocket(webSocketDebuggerUrl);
        await Promise.race([new Promise((ok, mal) => { b.onopen = ok; b.onerror = mal; }), espera(3000).then(() => { throw new Error('sin respuesta'); })]);
        b.send(JSON.stringify({ id: 1, method: 'Browser.close' }));
        cerrado = true;
      } catch { /* no respondió: se fuerza abajo */ }
    }
    await Promise.race([fin, espera(cerrado ? 3000 : 500)]);
    if (!terminado) { proc.kill('SIGKILL'); await Promise.race([fin, espera(3000)]); }
    // Si no se pudo cerrar por el canal de control, en Windows quedan procesos hijos: se cierran por su carpeta de perfil.
    if (!cerrado && process.platform === 'win32') {
      spawnSync('powershell', ['-NoProfile', '-Command', `Get-CimInstance Win32_Process | Where-Object { $_.CommandLine -like '*${perfil.split(/[\\/]/).pop()}*' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }`], { stdio: 'ignore', timeout: 20000 });
    }
    await espera(cerrado ? 1000 : 0);
    // Windows puede tener la carpeta tomada un momento después de cerrar: se reintenta.
    try { rmSync(perfil, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 }); } catch { /* queda en la carpeta temporal del sistema */ }
  }
}
