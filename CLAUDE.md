# App de estadísticas y control de boletas – Quini 6, Loto Plus y Telekino (Argentina)

## Mapa del código (leer solo el archivo que la tarea necesita)
Estado y próximo paso: `docs/HANDOFF.md` (solo la entrada de arriba). Sin dependencias: `npm start` / `npm test`.
- `server.js`: sirve `public/` y `data/*.csv`; `POST /api/actualizar`. Pruebas sin tocar data/: `node server.js <carpeta> <puerto>`.
- `server/actualizar/index.js`: orquesta, valida, respalda (`data/respaldo/`, 5 por juego) y escribe los CSV.
  Candado `data/actualizando.lock` entre procesos. `completar-historial.js`: completa ganadores en todo el histórico.
  `cli.js`: actualiza por comando (lo usa `.github/workflows/publicar.yml`, que además publica en GitHub Pages);
  sale con error si una fuente falla o un juego quedó atrasado (`controles.js`). `corregir.js`: compara el histórico con la fuente oficial.
- `scripts/armar-sitio.js`: arma `sitio/` (estático) · `public/sw.js` + `manifest.webmanifest`: app instalable.
  Un lector por juego (`quini6.js`, `lotoplus.js`, `telekino.js`, fuentes oficiales) + `comun.js` (descarga, montos, navegador sin pantalla).
- `public/js/reglas.js`: juegos, modalidades, qué paga cada una, días y hora de sorteo (único lugar de reglas).
- `public/js/agenda.js`: cuándo buscar resultados (hora del sorteo + `ESPERA_MIN`, reintentos, ventana); lo usan `app.js`
  (búsqueda automática con la app abierta) y `cli.js --si-corresponde` (tarea de GitHub en las noches de sorteo).
- `public/css/app.css`: estética "tablero" (colores en variables; acento por juego con `data-juego`; `@media print` = PDF en blanco).
- `public/js/control.js`: lógica pura del control de boletas · `datos.js`: lee y normaliza CSV.
- `public/js/estadisticas.js`: frecuencias, atraso, premios, jugadas raras, chi-cuadrado (lógica pura, igual a `referencia/`).
- `public/js/ui-estadisticas.js`: pantalla de estadísticas y PDF (impresión del navegador, estilos `@media print` en `app.css`).
- `public/js/generador.js` (criterio y generación, lógica pura) · `ui-combinaciones.js`: pantalla "Combinaciones".
- `public/js/ui-boletas.js`: pantalla de boletas · `historial.js`: localStorage (borrar por juego con deshacer) · `app.js`: arranque,
  botón Actualizar y búsqueda automática (`GET api/estado` distingue el servidor de la PC del sitio publicado).
- `test/control.test.js`, `test/actualizar.test.js`, `test/estadisticas.test.js`, `test/generador.test.js` (+ fragmentos reales de cada fuente en `test/fuentes/`).

## Objetivo
Una app (web, que funcione bien en el celular) con dos funciones principales:

1. **Botón "Actualizar estadísticas"**: descarga los sorteos nuevos de cada juego, los agrega a `data/*.csv`
   y recalcula todo: frecuencias, números más y menos salidos, atraso, ganadores y vacantes,
   jugadas raras y la prueba de azar (chi-cuadrado).
2. **Control de boletas**: el usuario carga su jugada (a mano o eligiendo un sorteo) y la app le dice cuántos
   aciertos tuvo en cada modalidad y si ganó algún premio.

Funciones extra:
- Exportar las estadísticas a PDF (decisión del usuario, 19/12/2026; reemplaza al Excel de `excel/`).
- Historial de las boletas cargadas por el usuario.
- Generar combinaciones "con criterio" (ver más abajo).

## Datos ya cargados (`data/`)
Período: diciembre 2025 – diciembre 2026. Los números van separados por espacio.

| Archivo | Juego | Columnas clave |
|---|---|---|
| `quini6.csv` | Quini 6 (miércoles y domingos) | tradicional, la_segunda, revancha, siempre_sale; `*_ganadores_6` (0 = vacante), `*_pozo_6`, ss_aciertos, ss_ganadores |
| `lotoplus.csv` | Loto Plus (miércoles y sábados) | numero_plus, tradicional, match, desquite, sale_o_sale; `*_ganadores_6` (0 = vacante, `I` = vacante deducida por el pozo, `?` = sin dato) |
| (los 3) | Niveles menores, al final de cada CSV | `{pre}_ganadores_{k}` y `{pre}_premio_{k}` (premio **por ganador**): Quini trad/seg 5-4, `ss_premio`, `extra_premio`; Loto trad/match 5-4, `sos_premio`; Telekino 14-13-12. Vacío = sin dato |
| `telekino.csv` | Telekino y Rekino (domingos) | telekino, rekino (15 números cada uno); telekino_ganadores_15 (0 / 1 / `I` / `?`), rekino_ganadores, rekino_premio_cu |

Las fechas no están en el mismo formato en todos los archivos: en Quini 6 y Loto Plus son `dd-mm-yyyy` y en Telekino `dd/mm/yyyy`.
Hay que normalizarlas.

## Reglas de cada juego
- **Quini 6**: 6 números del 00 al 45. Modalidades: Tradicional, La Segunda, Revancha y Siempre Sale; se suma el Pozo Extra.
  Tradicional y La Segunda pagan 6, 5 y 4 aciertos; la Revancha solo 6; el Siempre Sale siempre paga al que tenga más aciertos.
  El Pozo Extra se reparte entre quienes juntan los 6 números sumando los de Tradicional, La Segunda y Revancha.
  Para entrar hay que jugar Tradicional (que ya incluye La Segunda) y Revancha; no se marca ni se paga aparte
  (confirmado por el usuario el 19/12/2026). En la app, Tradicional + La Segunda es una sola casilla.
- **Loto Plus**: 6 números del 00 al 45 más el Número Plus (0 a 9). Modalidades: Tradicional, Match, Desquite y Sale o Sale.
  La apuesta incluye siempre las 4 modalidades y el Número Plus: no se eligen ni se pagan aparte (confirmado 19/12/2026).
  Tradicional y Match pagan 6, 5 y 4 aciertos (Match confirmado por el usuario el 19/12/2026).
  El Número Plus suma un premio extra solo si acertás los 6 números en Tradicional, Match, Desquite o Sale o Sale
  y además el dígito Plus (0 a 9) (confirmado por el usuario el 19/12/2026).
- **Telekino**: el cartón trae 15 números impresos al azar del 01 al 25. Se sortean 15 bolillas.
  Paga de 15 a 12 aciertos (confirmado por el usuario el 19/12/2026). El Rekino es un segundo sorteo con los mismos 15 números del cartón y nunca queda vacante
  (si nadie acierta 15, se reparte entre los de 14).
  **A confirmar con el usuario**: según él, en Río Negro se pueden elegir 3 de los 15 números del cartón.

## Fuentes para la actualización automática (oficiales)
Probadas en diciembre de 2026, también desde GitHub. Los sitios pueden cambiar: el lector tiene que fallar sin romper nada y avisar.
Montos: pozo = parte entera; premio por ganador = redondeado al peso.

- **Quini 6 — Lotería de Santa Fe**: `https://apps.loteriasantafe.gov.ar/Extractos/paginas/mostrarQuini6.xhtml?display=0`.
  Página JSF: muestra un sorteo; para otro se elige mes y sorteo con un pedido AJAX (cookie + ViewState). Solo los últimos 3 meses.
  Bloques "Tradicional Primer Sorteo", "Tradicional La Segunda del Quini", "Revancha", "Siempre Sale", "Premio Extra";
  "1° Premio" = 6 aciertos, "2°" = 5, "3°" = 4, con pozo, ganadores (o VACANTE) y premio por ganador.
- **Loto Plus — Lotería de la Ciudad**: `https://loto.loteriadelaciudad.gob.ar/includes/resultados-data.php?sorteo={N}`
  (JS con `window.RESULTADOS_DATA` y `window.PREMIOS_DATA` en JSON; la portada dice cuál es el último sorteo). Todo el histórico.
- **Telekino — telekino.com.ar/Resultados** (Lotería de la Provincia de Buenos Aires): la página se arma en el navegador (Blazor),
  así que se lee con Chrome/Edge sin pantalla (`conNavegador()` en `comun.js`; en GitHub usa el Chrome de ubuntu-latest).
  Un selector con los últimos 7 sorteos; tabla de 15 a 12 aciertos y la del Rekino (solo el nivel que pagó).

Antes (hasta diciembre de 2026) se usaban quini-6-resultados.com.ar, c5n.com y diariouno.com.ar: quini-6-resultados
bloquea los pedidos desde GitHub y las notas periodísticas tenían errores (ej. c5n 3853 y 3918).

## Estadísticas que se calculan (ver `referencia/analisis_*.py`)
- Frecuencia por número y por modalidad, números más y menos salidos, y atraso (sorteos que pasaron sin salir).
- Ganadores y vacantes por modalidad, y % de pozos vacantes.
- Jugadas raras:
  - Quini 6 y Loto Plus: 3 o más números consecutivos; suma fuera de 83–182; todos pares o todos impares;
    los 6 en la misma mitad (00–22 o 23–45); 4 o más en la misma decena; 3 o más repetidos del sorteo anterior;
    un número que sale en las 4 modalidades la misma noche.
  - Telekino: 8 o más consecutivos; suma fuera de 164–224; 4 o menos pares, o 10 o más; 11 o más (o 7 o menos)
    repetidos del sorteo anterior; Telekino y Rekino con 12 o más números iguales.
- Prueba chi-cuadrado de uniformidad. Conclusión actual: en los tres juegos, los resultados son compatibles con el azar.

## Generador de combinaciones
Las combinaciones generadas **no aumentan la probabilidad de ganar**, y la app tiene que decirlo claramente.
El criterio solo busca no compartir el premio si se gana:
- Al menos 3 números mayores a 31.
- 3 pares y 3 impares.
- Suma de los 6 números entre 110 y 160.
- Sin secuencias.
- Opción para incluir números "calientes".

## Requisitos
- Interfaz en español (Argentina).
- Leyenda visible: "Jugar compulsivamente es perjudicial para la salud".
- Sin datos personales: el historial de boletas se guarda solo en el dispositivo.
