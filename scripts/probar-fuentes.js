// Prueba qué fuentes de resultados responden desde la máquina donde corre (ej. los servidores de GitHub).
// No guarda nada: solo descarga y muestra si cada fuente trae lo esperado.
// Uso: node scripts/probar-fuentes.js     (CHROME=<ruta> para indicar el navegador sin pantalla del Telekino)
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const UA = 'Mozilla/5.0 (compatible; LoterBot/1.0; app no oficial de resultados)';
const mes = new Date().toISOString().slice(0, 7).replace('-', '');

async function bajar(url, opciones = {}) {
  const r = await fetch(url, { ...opciones, headers: { 'User-Agent': UA, ...opciones.headers }, signal: AbortSignal.timeout(30000) });
  return { status: r.status, texto: await r.text(), cookies: r.headers.getSetCookie?.() ?? [] };
}

// Quini 6 oficial (Lotería de Santa Fe): último sorteo y un sorteo anterior pedido como lo pide la página.
async function santaFe() {
  const url = 'https://apps.loteriasantafe.gov.ar/Extractos/paginas/mostrarQuini6.xhtml';
  const r = await bajar(url + '?display=0');
  if (!r.texto.includes('Tradicional Primer Sorteo')) return { ok: false, detalle: `HTTP ${r.status}, sin extracto` };
  const vs = r.texto.match(/name="javax\.faces\.ViewState"[^>]*value="([^"]+)"/)?.[1];
  const mesSel = r.texto.match(/<option value="([^"]+)"/)?.[1];                      // primer mes de la lista
  const sorteo = [...r.texto.matchAll(/<option value="([^"]+ - \d+)"/g)].map(m => m[1])[1]; // el sorteo anterior al último
  const cuerpo = new URLSearchParams({
    'javax.faces.partial.ajax': 'true', 'javax.faces.source': 'form:sorteoSeleccionado', 'javax.faces.partial.execute': 'form:sorteoSeleccionado',
    'javax.faces.partial.render': 'form', 'javax.faces.behavior.event': 'change', 'javax.faces.partial.event': 'change', form: 'form',
    'form:mesSeleccionado_input': mesSel, 'form:sorteoSeleccionado_input': sorteo, 'javax.faces.ViewState': vs,
  });
  const cookie = r.cookies.map(c => c.split(';')[0]).join('; ');
  const r2 = await bajar(url, { method: 'POST', body: cuerpo, headers: { Cookie: cookie, 'Faces-Request': 'partial/ajax', 'Content-Type': 'application/x-www-form-urlencoded' } });
  const ok2 = r2.texto.includes('Tradicional Primer Sorteo');
  return { ok: ok2, detalle: `último OK; sorteo anterior (${sorteo}): ${ok2 ? 'OK' : `HTTP ${r2.status}, sin extracto`}` };
}

// Loto Plus oficial (Lotería de la Ciudad): datos en JSON.
async function ciudad() {
  const r = await bajar('https://loto.loteriadelaciudad.gob.ar/');
  const sorteo = r.texto.match(/resultados-data\.php\?sorteo=(\d+)/)?.[1];
  if (!sorteo) return { ok: false, detalle: `HTTP ${r.status}, portada sin número de sorteo` };
  const d = await bajar(`https://loto.loteriadelaciudad.gob.ar/includes/resultados-data.php?sorteo=${sorteo}`);
  const ok = d.texto.includes('PREMIOS_DATA') && d.texto.includes('premio_unid');
  return { ok, detalle: `sorteo ${sorteo}: HTTP ${d.status}${ok ? ', con ganadores y premios' : ', sin datos'}` };
}

// Telekino oficial: la página se arma con el navegador (Blazor), así que se abre uno sin pantalla.
async function telekino() {
  const r = await bajar('https://www.telekino.com.ar/Resultados');
  if (r.status !== 200) return { ok: false, detalle: `HTTP ${r.status}` };
  const nav = [process.env.CHROME, '/usr/bin/google-chrome', '/usr/bin/chromium-browser',
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Google/Chrome/Application/chrome.exe'].find(p => p && existsSync(p));
  if (!nav) return { ok: false, detalle: 'página OK, pero no hay navegador para leerla' };
  const proc = spawn(nav, ['--headless=new', '--disable-gpu', '--no-sandbox', '--remote-debugging-port=9339', `--user-data-dir=${mkdtempSync(join(tmpdir(), 'loter-nav-'))}`, 'about:blank']);
  const espera = ms => new Promise(res => setTimeout(res, ms));
  try {
    let pag;
    for (let i = 0; i < 75 && !pag; i++) { await espera(200); try { pag = (await (await fetch('http://127.0.0.1:9339/json')).json()).find(t => t.type === 'page'); } catch {} }
    if (!pag) return { ok: false, detalle: 'el navegador no arrancó' };
    const ws = new WebSocket(pag.webSocketDebuggerUrl);
    await new Promise(res => { ws.onopen = res; });
    let id = 0; const pend = {};
    ws.onmessage = e => { const m = JSON.parse(e.data); pend[m.id]?.(m.result); };
    const cdp = (method, params = {}) => new Promise(res => { pend[++id] = res; ws.send(JSON.stringify({ id, method, params })); });
    await cdp('Page.navigate', { url: 'https://www.telekino.com.ar/Resultados' });
    let texto = '';
    for (let i = 0; i < 30 && !/14 ACIERTOS/.test(texto); i++) {
      await espera(500);
      texto = (await cdp('Runtime.evaluate', { expression: 'document.body.innerText', returnByValue: true })).result?.value ?? '';
    }
    ws.close();
    const sorteo = texto.match(/\n(\d{4})\s*\n\s*\d\d\/\d\d\/\d{4}/)?.[1];
    return { ok: /14 ACIERTOS/.test(texto), detalle: /14 ACIERTOS/.test(texto) ? `sorteo ${sorteo ?? '?'} con ganadores por nivel` : 'la página no mostró resultados' };
  } finally {
    // Cerrar el navegador entero (incluidos sus procesos hijos) por su canal de control; si no responde, matarlo.
    try {
      const { webSocketDebuggerUrl } = await (await fetch('http://127.0.0.1:9339/json/version')).json();
      const b = new WebSocket(webSocketDebuggerUrl);
      await new Promise(res => { b.onopen = res; });
      b.send(JSON.stringify({ id: 1, method: 'Browser.close' }));
      await espera(1500);
    } catch { /* ya estaba cerrado */ }
    if (proc.exitCode === null) spawnSync(process.platform === 'win32' ? 'taskkill' : 'kill', process.platform === 'win32' ? ['/T', '/F', '/PID', String(proc.pid)] : ['-9', String(proc.pid)]);
  }
}

const simple = (url, esperado) => async () => {
  const r = await bajar(url);
  const ok = r.status === 200 && (!esperado || r.texto.includes(esperado));
  return { ok, detalle: `HTTP ${r.status}` };
};

const FUENTES = [
  ['Quini 6 · Lotería de Santa Fe (oficial)', santaFe],
  ['Loto Plus · Lotería de la Ciudad (oficial)', ciudad],
  ['Telekino · telekino.com.ar (oficial)', telekino],
  ['Ganadores Loto · sitemap de c5n', simple(`https://www.c5n.com/sitemap/news-full/sitemap-${mes}.xml.gz`)],
  ['Ganadores Telekino · sitemap de diariouno', simple(`https://www.diariouno.com.ar/sitemap/news-full/sitemap-${mes}.xml.gz`)],
  ['Fuente actual · quini-6-resultados', simple('https://www.quini-6-resultados.com.ar/', 'Quini')],
];

let fallas = 0;
for (const [nombre, probar] of FUENTES) {
  const r = await probar().catch(e => ({ ok: false, detalle: e.message }));
  if (!r.ok) fallas++;
  console.log(`${r.ok ? 'OK   ' : 'FALLA'} ${nombre}: ${r.detalle}`);
}
console.log(`\n${FUENTES.length - fallas} de ${FUENTES.length} fuentes responden desde esta máquina.`);
