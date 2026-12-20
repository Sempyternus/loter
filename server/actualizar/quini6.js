// Quini 6: fuente oficial, Lotería de Santa Fe (página de extractos, JSF/PrimeFaces).
// La página muestra un sorteo por vez; para otro se elige mes y sorteo como lo hace la página (pedido AJAX
// con la cookie de sesión y el "ViewState"). Muestra los últimos 3 meses. Montos: parte entera.
import { UA, aTexto, numeros, monto, cantidad, MESES } from './comun.js';

const URL_SF = 'https://apps.loteriasantafe.gov.ar/Extractos/paginas/mostrarQuini6.xhtml';
const N6 = '((?:\\d{2} ){5}\\d{2})';
const MODS = [['tradicional', 'Tradicional Primer Sorteo'], ['la_segunda', 'Tradicional La Segunda del Quini'], ['revancha', 'Revancha'], ['siempre_sale', 'Siempre Sale']];
const SIN_DATO = { trad_ganadores_6: '?', seg_ganadores_6: '?', rev_ganadores_6: '?' };
const DIAS = ['domingo', 'lunes', 'martes', 'miercoles', 'jueves', 'viernes', 'sabado'];
const DINERO = /^\d{1,3}(?:\.\d{3})*,\d\d$/;

// Opciones del formulario: meses ("Diciembre 2026") y sorteos ("Domingo 13 - 3434"). Elegida = la marcada o la primera.
export function estado(form) {
  const select = id => {
    const html = form.match(new RegExp(`<select[^>]*id="form:${id}_input"[\\s\\S]*?</select>`))?.[0] ?? '';
    const ops = [...html.matchAll(/<option value="([^"]*)"( selected="selected")?/g)].map(m => ({ valor: m[1], sel: !!m[2] }));
    return { ops, sel: (ops.find(o => o.sel) ?? ops[0])?.valor };
  };
  const meses = select('mesSeleccionado'), sorteos = select('sorteoSeleccionado');
  const nro = v => Number(v?.match(/ - (\d+)$/)?.[1]);
  return { meses: meses.ops.map(o => o.valor), mes: meses.sel, sorteos: sorteos.ops.map(o => nro(o.valor)), valores: sorteos.ops.map(o => o.valor), sorteo: nro(sorteos.sel), valorSorteo: sorteos.sel };
}

// Formulario con un extracto → fila del CSV. Exige que el sorteo elegido sea `sorteo`, que el extracto sea de ese
// sorteo (el enlace al PDF oficial lleva su número), que el día de la semana cuadre con la fecha y que estén los 4 juegos.
export function parsear(form, sorteo) {
  const st = estado(form);
  if (st.sorteo !== sorteo) throw new Error(`la página muestra el sorteo ${st.sorteo || '?'} y no el ${sorteo}`);
  const id = form.match(/param_ID_sor=(\d+)/)?.[1];
  if (!id || !id.endsWith(String(sorteo))) throw new Error(`el extracto en pantalla no es del sorteo ${sorteo}`);
  const [, diaSem, dia] = st.valorSorteo.match(/^(\S+) (\d{1,2}) - \d+$/) ?? [];
  const [mesTxt, anio] = (st.mes ?? '').toLowerCase().split(' ');
  const m = MESES.indexOf(mesTxt) + 1;
  if (!dia || !m || !/^\d{4}$/.test(anio)) throw new Error(`fecha ilegible del sorteo ${sorteo}`);
  const d = new Date(Date.UTC(+anio, m - 1, +dia));
  if (d.getUTCDate() !== +dia || DIAS[d.getUTCDay()] !== diaSem.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')) {
    throw new Error(`la fecha del sorteo ${sorteo} no cuadra (${st.valorSorteo}, ${st.mes})`);
  }
  const fila = { sorteo, fecha: `${dia.padStart(2, '0')}-${String(m).padStart(2, '0')}-${anio}` };

  // Texto con el borde de cada celda marcado ("|"): una celda vacía no se confunde con la siguiente.
  const t = aTexto(form.replace(/<\/t[dh]>/gi, ' | '));
  // Cada juego: desde su título hasta el título del siguiente.
  const pos = MODS.map(([, titulo]) => t.search(new RegExp(`${titulo} ${N6}`)));
  if (pos.some(p => p < 0)) throw new Error(`el extracto del sorteo ${sorteo} no trae los números (¿sorteo especial?)`);
  const fin = t.search(/Premio Extra/i);
  const sec = MODS.map((_, i) => t.slice(pos[i], i < 3 ? pos[i + 1] : fin > pos[3] ? fin : undefined));
  MODS.forEach(([c, titulo], i) => { fila[c] = numeros(sec[i].match(new RegExp(`${titulo} ${N6}`))[1], 6, 0, 45); });
  if (MODS.some(([c]) => !fila[c])) throw new Error(`números inválidos en el extracto del sorteo ${sorteo}`);

  // Renglón "k° Premio | pozo | ganadores | premio c/u |" (1° = 6 aciertos, 2° = 5, 3° = 4) → celdas, o null.
  const celdas = (s, inicio, n) => {
    const x = s.match(new RegExp(`${inicio} ?\\|${' ?([^|]*?) ?\\|'.repeat(n)}`, 'i'));
    return x ? x.slice(1) : null;
  };
  const dinero = c => (DINERO.test(c ?? '') ? monto(c) : null);
  // Premio por ganador: solo con ganadores y un monto válido distinto de cero.
  const porGanador = (g, c) => (g && g !== '0' && dinero(c) && dinero(c) !== '0' ? dinero(c) : '');
  const premios = (s, pre, menores) => {
    const x = celdas(s, '1° ?Premio', 3);
    const g = x && cantidad(x[1]);
    if (g == null || dinero(x[0]) == null) return false;
    fila[`${pre}_ganadores_6`] = g;
    fila[`${pre}_pozo_6`] = dinero(x[0]);
    if (menores) {
      for (const [k, orden] of [[5, 2], [4, 3]]) {
        const y = celdas(s, `${orden}° ?Premio`, 3), gk = y ? cantidad(y[1]) : null;
        fila[`${pre}_ganadores_${k}`] = gk ?? '';
        fila[`${pre}_premio_${k}`] = porGanador(gk, y?.[2]);
      }
    }
    return true;
  };
  const completos = [premios(sec[0], 'trad', true), premios(sec[1], 'seg', true), premios(sec[2], 'rev', false)].every(Boolean);
  if (!completos) Object.assign(fila, SIN_DATO); // sin ganadores publicados todavía: se reintenta después

  // Siempre Sale: "1° Premio | pozo | aciertos | ganadores | premio c/u |". Siempre paga: sin ganadores = sin dato.
  const ss = celdas(sec[3], '1° ?Premio', 4);
  const ssG = ss && /^\d$/.test(ss[1]) ? cantidad(ss[2]) : null;
  const ssOk = ssG && ssG !== '0';
  fila.ss_aciertos = ssOk ? ss[1] : '';
  fila.ss_ganadores = ssOk ? ssG : '';
  fila.ss_premio = ssOk ? porGanador(ssG, ss[3]) : '';
  // Premio Extra: "Premios $ | pozo | ganadores | premio c/u |".
  const ex = fin >= 0 ? celdas(t.slice(fin), 'Premios \\$', 3) : null;
  const exG = ex && dinero(ex[0]) != null ? cantidad(ex[1]) : null;
  fila.extra_ganadores = exG ?? '';
  fila.extra_premio = porGanador(exG, ex?.[2]);
  return fila;
}

// Sesión con la página: guarda la cookie y el ViewState, y permite cambiar de mes o de sorteo.
export async function sesion() {
  const cookies = new Map();
  let vs = null, form = '';
  const pedir = async (url, opciones = {}) => {
    const r = await fetch(url, { ...opciones, headers: { 'User-Agent': UA, Cookie: [...cookies].map(([k, v]) => `${k}=${v}`).join('; '), ...opciones.headers }, signal: AbortSignal.timeout(30000) });
    for (const c of r.headers.getSetCookie?.() ?? []) { const kv = c.split(';')[0], i = kv.indexOf('='); cookies.set(kv.slice(0, i), kv.slice(i + 1)); }
    if (!r.ok) throw new Error(`la Lotería de Santa Fe respondió ${r.status}`);
    return r.text();
  };
  const html = await pedir(`${URL_SF}?display=0`);
  form = html.match(/<form id="form"[\s\S]*?<\/form>/)?.[0] ?? '';
  vs = html.match(/name="javax\.faces\.ViewState"[^>]*value="([^"]+)"/)?.[1];
  if (!form || !vs) throw new Error('la página de extractos de Santa Fe cambió de formato');

  const cambiar = async (campo, mes, valorSorteo) => {
    const src = `form:${campo}`;
    const body = new URLSearchParams({
      'javax.faces.partial.ajax': 'true', 'javax.faces.source': src, 'javax.faces.partial.execute': src, 'javax.faces.partial.render': 'form',
      'javax.faces.behavior.event': 'change', 'javax.faces.partial.event': 'change', form: 'form',
      'form:mesSeleccionado_input': mes, 'form:sorteoSeleccionado_input': valorSorteo ?? '', 'javax.faces.ViewState': vs,
    });
    const xml = await pedir(URL_SF, { method: 'POST', body, headers: { 'Faces-Request': 'partial/ajax', 'X-Requested-With': 'XMLHttpRequest' } });
    const nuevo = xml.match(/<update id="form"><!\[CDATA\[([\s\S]*?)\]\]><\/update>/)?.[1];
    if (!nuevo) throw new Error('la Lotería de Santa Fe rechazó el pedido del sorteo');
    vs = xml.match(/ViewState[^>]*><!\[CDATA\[([^\]]+)\]\]>/)?.[1] ?? vs;
    form = nuevo;
  };

  // Último sorteo publicado: el mayor del mes más reciente (la página abre en ese mes).
  const st0 = estado(form);
  const maximo = st0.mes === st0.meses[0] && st0.sorteos.length ? Math.max(...st0.sorteos) : 0;
  if (!maximo) throw new Error('la página de extractos de Santa Fe no muestra el último sorteo (¿cambió el formato?)');
  const vistos = new Map([[st0.mes, st0.sorteos]]); // mes → sorteos, para no recorrer los meses de nuevo

  // Deja elegido el sorteo n y devuelve el formulario, o null si la página no lo tiene
  // (todavía no salió o es más viejo que los 3 meses que muestra).
  const ir = async n => {
    let st = estado(form);
    const listo = () => (st.sorteo === n ? form : null);
    const elegir = async () => { await cambiar('sorteoSeleccionado', st.mes, st.valores[st.sorteos.indexOf(n)]); st = estado(form); return listo(); };
    if (st.sorteos.includes(n)) return listo() ?? elegir();
    if (n > maximo) return null;
    const mes = [...vistos].find(([, l]) => l.includes(n))?.[0] ?? st.meses.find(m => !vistos.has(m));
    if (!mes) return null; // ya se vieron todos los meses y no está
    await cambiar('mesSeleccionado', mes, st.valorSorteo);
    st = estado(form);
    if (st.mes !== mes) throw new Error(`la página no cambió al mes ${mes}`); // evita dar vueltas sin fin
    vistos.set(st.mes, st.sorteos);
    return st.sorteos.includes(n) ? listo() ?? elegir() : ir(n);
  };
  return { ir, maximo };
}

// Fila oficial del sorteo n, o null si la página no lo muestra. Una sola sesión por `cache`.
export async function oficial(n, cache = new Map()) {
  if (!cache.has('santafe')) cache.set('santafe', sesion());
  const form = await (await cache.get('santafe')).ir(n);
  return form && parsear(form, n);
}

// Reintenta los ganadores de un sorteo ya cargado (solo si la fuente trae la misma fecha y los mismos números).
export async function ganadores(fila, cache = new Map()) {
  const nueva = await oficial(Number(fila.sorteo), cache);
  const iguales = nueva && nueva.fecha === fila.fecha && MODS.every(([c]) => nueva[c] === fila[c]);
  return iguales && nueva.trad_ganadores_6 !== '?' ? nueva : null;
}

// Sorteos posteriores a `ultimo`, del más viejo al más nuevo. Si la fuente no responde, o el sorteo siguiente
// ya no figura (pasaron más de 3 meses sin actualizar), lanza error. `s`: sesión (para tests).
export async function nuevos(ultimo, s = null) {
  s ??= await sesion();
  const avisos = [], filas = [];
  for (let n = ultimo + 1; n <= Math.min(s.maximo, ultimo + 10); n++) {
    try {
      const form = await s.ir(n);
      if (!form) throw new Error(`no figura en la página de la Lotería de Santa Fe (muestra solo los últimos 3 meses; el último es el ${s.maximo})`);
      filas.push(parsear(form, n));
    } catch (e) {
      if (!filas.length) throw new Error(`Sorteo ${n}: ${e.message}`);
      avisos.push(`Sorteo ${n}: ${e.message}`); break; // se guardan los anteriores
    }
  }
  return { filas, avisos };
}
