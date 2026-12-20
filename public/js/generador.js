// Generador de combinaciones "con criterio" (Quini 6 y Loto Plus: 6 números del 00 al 45).
// NO aumenta la probabilidad de ganar: solo evita combinaciones muy jugadas para no compartir el premio.
// Lógica pura: `azar` es inyectable para los tests (por defecto, crypto del navegador o de Node).

export const CRITERIO = { mayoresA: 31, minMayores: 3, pares: 3, suma: [110, 160], calientes: 2 };

// Devuelve la lista de criterios que NO cumple la combinación (vacía = cumple todo).
export function fallas(nums) {
  const l = [...nums].sort((a, b) => a - b), f = [];
  if (l.filter(n => n > CRITERIO.mayoresA).length < CRITERIO.minMayores) f.push(`menos de ${CRITERIO.minMayores} números mayores a ${CRITERIO.mayoresA}`);
  if (l.filter(n => n % 2 === 0).length !== CRITERIO.pares) f.push('no tiene 3 pares y 3 impares');
  const s = l.reduce((a, b) => a + b, 0);
  if (s < CRITERIO.suma[0] || s > CRITERIO.suma[1]) f.push(`la suma (${s}) está fuera de ${CRITERIO.suma.join('–')}`);
  if (l.some((n, i) => i && n - l[i - 1] === 1)) f.push('tiene números consecutivos');
  return f;
}

const azarCripto = () => crypto.getRandomValues(new Uint32Array(1))[0] / 2 ** 32;

// Genera `cantidad` combinaciones distintas que cumplen el criterio.
// calientes: lista de números "calientes"; si viene, cada combinación incluye CRITERIO.calientes de ellos.
export function generar({ cantidad = 1, calientes = null, plus = false, azar = azarCripto } = {}) {
  const entero = n => Math.floor(azar() * n);
  const elegir = (lista, k, ya) => {
    const disp = lista.filter(x => !ya.has(x));
    while (k-- > 0 && disp.length) ya.add(disp.splice(entero(disp.length), 1)[0]);
  };
  const todos = Array.from({ length: 46 }, (_, i) => i);
  const out = [], vistas = new Set();
  const limite = 20000 + cantidad * 5000; // pocas combinaciones al azar cumplen el criterio
  for (let intento = 0; out.length < cantidad && intento < limite; intento++) {
    const ya = new Set();
    if (calientes?.length) elegir(calientes, CRITERIO.calientes, ya);
    elegir(todos, 6 - ya.size, ya);
    const nums = [...ya].sort((a, b) => a - b), clave = nums.join('-');
    if (nums.length !== 6 || vistas.has(clave) || fallas(nums).length) continue;
    vistas.add(clave);
    out.push({ numeros: nums, plus: plus ? entero(10) : null, suma: nums.reduce((a, b) => a + b, 0) });
  }
  if (out.length < cantidad) throw new Error('No se encontraron combinaciones que cumplan el criterio');
  return out;
}
