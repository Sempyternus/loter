# HANDOFF — estado y próximo paso (las entradas nuevas van ARRIBA)

## 2026-12-20 · Borrar historial + búsqueda automática según el horario de sorteo — SUBIDO
- **Borrar historial** (Mis boletas): botón "Borrar historial de <juego> (N)", pide confirmación, borra solo ese juego y
  ofrece "Deshacer" 10 s (si se borran dos juegos seguidos, deshace los dos). `historial.js`: `borrarJuego`, `restaurar`.
- **Horarios** en `reglas.js` (`hora`, hora argentina): Quini 6 mié/dom 21:15, Loto Plus mié/sáb 22:00, Telekino dom 16:30
  (según prensa: La Nación, c5n; el del Telekino cambió varias veces, verificar si deja de llegar a tiempo).
- **`public/js/agenda.js`**: `ESPERA_MIN = 30` (los "x minutos" después del sorteo; cambiar ahí), reintento cada 10 min,
  ventana de 6 h. Lo usan la app y la tarea de GitHub.
- **App abierta**: casilla "Buscar los resultados solo…" (prendida por defecto). Con `npm start` busca en las loterías
  solo los juegos pendientes (`POST api/actualizar?juegos=`); en el sitio publicado relee los datos (y cada 1 h si la
  tarea de GitHub se atrasó). Aviso "Llegaron resultados nuevos". Al llegar datos ya no se borra la boleta que se está
  marcando. Errores visibles en la línea de estado y espera más larga tras fallar (10→20→30 min).
- **Tarea de GitHub**: cada 15 min dom 17:00–20:45 y sáb/dom/mié 21:00–01:45 (ART) con `cli.js --si-corresponde` (solo
  busca si falta el sorteo de esa noche; no marca en rojo) + control completo diario 11:00 (marca en rojo y manda mail).
- **Revisión adversarial** (2 revisores: borrado/estado de pantalla y agenda/carga): 14 hallazgos corregidos. Tests nuevos:
  `test/agenda.test.js`, `test/historial.test.js` (H5–H7), S1/S1b (fecha ilegible colgaba la agenda y el control de
  atraso), S2, S5. Los de pantalla se reprodujeron con un DOM simulado (scratchpad) y en el navegador.
- **Probado**: 73 tests OK; en el navegador con hora simulada, la app buscó sola el Quini 6 3435 en Santa Fe, mostró el
  error forzado del Telekino y conservó la boleta; borrar y deshacer en pantalla.
- **Próximo paso**: mirar las corridas nocturnas en GitHub (la primera: hoy domingo 17:00 ART, Telekino).

## 2026-12-20 · Lectores oficiales escritos, histórico corregido, la tarea avisa si falla — SUBIDO (b249115)
- **Lectores nuevos** (`server/actualizar/`): `quini6.js` (Lotería de Santa Fe, JSF + AJAX), `lotoplus.js` (Lotería de
  la Ciudad, JSON) y `telekino.js` (telekino.com.ar con navegador sin pantalla: `conNavegador()` en `comun.js`).
  Se quitaron los de quini-6-resultados, c5n y diariouno (y sus fragmentos de test). Cada lector exporta
  `nuevos(ultimo)`, `ganadores(fila, cache)` y `oficial(n, cache)`.
- **Revisión adversarial** (2 revisores: datos mal guardados / fallas y cuelgues): 12 hallazgos, cada uno con su test
  (A1–A4, B1–B4 en `test/actualizar.test.js`) y corregido. Claves: Quini se lee celda por celda y verifica que el
  extracto sea del sorteo (`param_ID_sor` del PDF) y que el día de la semana cuadre; ceros de relleno = sin dato;
  un hueco (sorteo que ya no figura) es error, no "sin novedades"; el navegador usa puerto libre (DevToolsActivePort),
  tiene límite de tiempo total y se cierra siempre (en Windows Edge cierra el proceso lanzador: no es error).
  B5/B6 (perfiles temporales que quedaban, esperas sin límite) se corrigieron sin test automático; verificado a mano:
  0 procesos y 0 carpetas `loter-nav-*` después de cada corrida.
- **Histórico corregido con la fuente oficial** (`node server/actualizar/corregir.js data --aplicar`; copia previa en
  `data/respaldo/antes-de-oficiales-*.csv`, no se rota): Quini 23 valores (22 sorteos de los últimos 3 meses), Loto 529
  (106 sorteos, todo el período), Telekino 27 (últimos 7). Ej.: Loto 3853 Match 4 aciertos 844→884 y $4.040→$3.857;
  Loto 3933 Sale o Sale $336.428.571→$466.613.830; varios Loto con "0 ganadores" de 5/4 que eran cientos; Quini 3418
  pozo = total (no lo de cada ganador); Quini La Segunda 4 aciertos con premio mínimo garantizado ($5.547,85).
  Las "I" (vacante deducida) con dato oficial pasaron a 0. Segunda comparación: 0 diferencias.
  Test de referencia del Loto (`estadisticas.test.js`) actualizado: Desquite 3841–3844 ahora tiene dato (101 vacantes, 4 ganadores).
- **La tarea avisa**: `cli.js` sale con código 1 si un juego falla o quedó atrasado (`controles.js`: falta un sorteo o
  siguen sin ganadores a las 10:00 del día siguiente, hora argentina). `publicar.yml`: el paso de búsqueda falla sin
  frenar el guardado ni la publicación; al final la tarea se marca en rojo (GitHub manda mail) y deja un resumen.
- **Probado**: 55 tests OK; borrando los 2 últimos sorteos de cada juego en una copia, la actualización los vuelve a traer
  idénticos; con el Telekino forzado a fallar, Quini y Loto se guardan y la salida es 1.
- **En GitHub**: corrida manual 50596726826 OK (los 3 juegos "sin sorteos nuevos", sin errores; el navegador del Telekino
  arrancó en ubuntu-latest). Sitio publicado con los datos corregidos.
- **Próximo paso**: revisar la corrida de las 23:45 del 20/12 (primeros sorteos nuevos leídos desde GitHub: Quini 3436 y
  Telekino 2459; en GitHub todavía no se leyó el texto de un sorteo del Telekino, solo la lista). Telekino 2408 y 2409 siguen con "?" (la página
  oficial solo muestra 7 sorteos). Monetización y contacto de la página de privacidad: siguen pendientes del usuario.

## 2026-12-20 · Fuentes oficiales relevadas — RESPONDEN DESDE GITHUB
- Corrida "Probar fuentes" en GitHub (run 50589999103): Santa Fe OK (último y anterior), Ciudad OK, Telekino OK
  (con navegador sin pantalla), c5n y diariouno OK; quini-6-resultados 403 (confirmado: solo esa bloquea).

- **Quini 6 · Lotería de Santa Fe**: `https://apps.loteriasantafe.gov.ar/Extractos/paginas/mostrarQuini6.xhtml?display=0`
  (HTML; JSF/PrimeFaces). Trae las 4 modalidades, ganadores y premio c/u por nivel, Siempre Sale (aciertos) y Premio
  Extra. Otro sorteo: POST AJAX con `javax.faces.ViewState` + cookie y `form:mesSeleccionado_input` /
  `form:sorteoSeleccionado_input` (valores tipo "Diciembre 2026" / "Domingo 13 - 3434"). Solo los últimos 3 meses.
  Sin CAPTCHA. Usa cookies TS* (F5): puede bloquear servidores; verificar.
- **Loto Plus · Lotería de la Ciudad**: `https://loto.loteriadelaciudad.gob.ar/includes/resultados-data.php?sorteo=N`
  devuelve JS con JSON (`window.PREMIOS_DATA`): números de las 4 modalidades + Plus, y por nivel `ganadores`
  ("VACANTE" o número) y `premio_unid`. Anda para todo nuestro período (probado 3850). La portada trae el último N.
  Corrige datos de c5n: **3918 Desquite = VACANTE (nuestro 0 era correcto)**; 3853 Match 4 = $3.857 (teníamos 4.040).
- **Telekino · telekino.com.ar/Resultados**: Blazor Server (se arma en el navegador): hace falta un navegador sin
  pantalla. Trae Telekino 15-12 (ganadores y premio c/u), Rekino 14 y premios por N° de cartón. Solo últimos 7 sorteos.
- Prueba: `node scripts/probar-fuentes.js` (+ `.github/workflows/probar-fuentes.yml`, solo a mano). Desde la PC: 6 de 6 OK.

**Próximo paso**: subir la prueba (con OK del usuario) y correrla en GitHub; con las fuentes que respondan, escribir
los lectores nuevos con tests (fragmentos reales en `test/fuentes/`) y completar el histórico desde la fuente oficial.

## 2026-12-20 · PUBLICADO: https://sempyternus.github.io/loter/ (repo público Sempyternus/loter)
- Primer commit y push con OK del usuario (autor con el correo anónimo de GitHub, no el personal). Pages = "GitHub Actions".
- **Bloqueo**: quini-6-resultados.com.ar (detrás de Cloudflare) responde 403 a los servidores de GitHub. La tarea
  automática corre pero no trae sorteos nuevos (queda en verde: solo marca error si fallan los 3 juegos).
  Desde la PC del usuario sí funciona. No se sabe todavía si c5n / diariouno también bloquean.
- **Próximo paso** (decisión del usuario): cambiar la fuente de números por una que no bloquee (idealmente la
  oficial de cada lotería) o actualizar desde la PC del usuario con una tarea programada de Windows que suba los CSV.

## 2026-12-20 · Preparado para publicar
**Hecho**
- Sitio estático: `node scripts/armar-sitio.js` arma `sitio/` (public/ + los 3 CSV; ignorado por git).
- `server/actualizar/cli.js`: busca sorteos nuevos por comando (código 1 solo si fallan los tres juegos).
- `.github/workflows/publicar.yml`: 3 veces por día (23:45, 02:30 y 11:00 ART) actualiza, guarda los CSV con un
  commit de "loter-bot" y publica en GitHub Pages (solo si hubo datos nuevos); también al subir a main y a mano.
- Botón "Actualizar" en el sitio publicado (sin API): vuelve a leer los datos y muestra el último sorteo de cada juego.
- PWA: `manifest.webmanifest`, íconos `img/icono-*.png` (salen de `img/icono.svg`), `sw.js` (red primero; sin
  conexión usa la copia). Probado en Edge: se registra y abre sin conexión con los datos.
- Aviso "no oficial / +18" al pie y `privacidad.html`. `.gitignore`: sitio/, respaldos, candado, .claude/.

**Próximo paso** (necesita OK del usuario): crear repo en GitHub (cuenta con sesión iniciada en `gh`), primer
commit y push, activar Pages con origen "GitHub Actions" y correr la tarea a mano. Riesgo a verificar en la primera
corrida: que los sitios de origen no bloqueen las descargas desde los servidores de GitHub (EE. UU.).

## 2026-12-20 · Rediseño visual "tablero de lotería"
**Hecho** (mismas funciones; solo cambia el aspecto)
- `app.css` reescrito: paño oscuro, bolillas con volumen, acento por juego (`data-juego` en cada `<section>`:
  Quini verde, Loto violeta, Telekino naranja). Todos los colores son variables: `@media print` las pasa a blanco.
- "Mis boletas": boleta tipo ticket con los números elegidos (tocar una bolilla la saca), cartón 5×5 en Telekino,
  "Próximo sorteo" (`dias` en `reglas.js`; `proximoSorteo` en `ui-boletas.js`, con test).
- Resultado: las bolillas caen una por una, aciertos en dorado; confeti solo si hay premio. Sin premio, mensaje
  sobrio a propósito (nada de "¡casi!": juego responsable). Respeta "reducir movimiento" del celular.
- Estadísticas: bolillas en más/menos salidos y "Mapa de calor" (también sale en el PDF). `npm test`: 59 OK.
- Probado en el navegador a 375 px (los 3 juegos, resultado con y sin premio, Combinaciones) y PDF del Quini (10 págs).

**Próximo paso** (decisiones pendientes del usuario, ver propuesta del 20/12)
- Aportes: Cafecito y/o Mercado Pago (cuenta a crear por el usuario) → botón "Apoyar".
- Publicación: repo en GitHub + hosting estático + actualización automática programada; PWA instalable;
  aviso "app no oficial / +18" y página de privacidad.

## 2026-12-20 · Ganadores de todos los niveles
**Hecho**
- Columnas nuevas al final de cada CSV (se agregan solas): ganadores y premio POR GANADOR de los niveles menores
  (Quini trad/seg 5 y 4, Siempre Sale, Pozo Extra; Loto trad/match 5 y 4, Sale o Sale; Telekino 14, 13 y 12).
- "Mis boletas": línea "Ganadores del sorteo" por modalidad y monto cuando la boleta gana un nivel menor.
- c5n publica el premio de 5/4 a veces como pozo TOTAL (notas hasta ~3889) y a veces por ganador: se deduce
  comparando Tradicional y Match (mismo pozo por nivel) y se divide; si no cuadra, el monto queda vacío.
- Montos con error de tipeo ("$606-758") quedan vacíos. "Actualizar" reintenta niveles faltantes en los últimos 6.
- Revisión adversarial: candado entre procesos, respaldo `respaldo/antes-de-niveles-{juego}.csv` (no se rota),
  reintento del renombrado en Windows; lectores: cantidad antes que "vacante", monto pegado a "$" no es cantidad,
  Telekino exige "c/u", "total" dudoso si los niveles se contradicen. `npm test`: 55 OK.
- Histórico completado en `data/` el 20/12/2026 (0 datos pisados; Quini 105/105, Loto 89/106, Telekino 44/52).
  Regresión del premio mayor contra las fuentes: sin diferencias salvo Loto 3918 (ya conocido).
- Sorteo 3945 del Loto (19/12) entró con ganadores pendientes: c5n aún no publicó la nota.

- Estadísticas: secciones "Ganadores por nivel" (promedio, mín–máx del premio c/u) y "Ganadores por sorteo"
  (`estadisticas.ganadoresPorNivel`); salen también en el PDF.
- Loto: "total" solo si 5 y 4 aciertos lo confirman (caso 3888: premio copiado de Tradicional a Match).
  Se recalcularon las columnas nuevas del Loto: 32 montos de 9 sorteos quedaron vacíos (dudosos). `npm test`: 58 OK.

**Próximo paso**: nada pendiente de código. Revisar Loto 3918 (Desquite) en el extracto oficial.


## 2026-12-19 · Etapa 4: generador de combinaciones
**Hecho**
- Pestaña "Combinaciones" (Quini 6 y Loto Plus): 1 a 5 combinaciones con el criterio de CLAUDE.md (3+ mayores a 31,
  3 pares/3 impares, suma 110–160, sin consecutivos) y opción "calientes" (2 de los 8 más salidos del juego).
  Loto Plus suma un Número Plus al azar. Telekino: explica que no se eligen números.
- Aviso visible: no aumenta la probabilidad de ganar. Azar con `crypto` (no `Math.random`).
- "Usar en Mis boletas" carga la combinación en la pantalla de control.
- Solo ~1,2% de las combinaciones al azar cumple el criterio: se genera por descarte (milisegundos).
- `npm test`: 36 tests OK (500 combinaciones generadas verificadas una por una).

**Pendiente del usuario**: todas las reglas confirmadas (Telekino, Match, Pozo Extra, Número Plus); queda revisar el dato
del Loto 3918. Con eso, todas las funciones de CLAUDE.md están hechas.

## 2026-12-19 · Etapa 3: estadísticas y PDF
**Hecho**
- Pestaña "Estadísticas" por juego: resumen (chi-cuadrado con p-valor, % vacantes por modalidad, Número Plus,
  Rekino), más/menos salidos, más atrasados, ganadores del premio mayor, jugadas raras y frecuencia de cada número.
- Verificado contra `excel/*.xlsx` (valores leídos del archivo): frecuencias y atraso de todos los números, χ²,
  suma promedio, ganadores/vacantes y la lista completa de jugadas raras (94 / 107 / 33) **idénticos**.
- "Exportar PDF" = imprimir del navegador → "Guardar como PDF" (sin dependencias, anda en el celular). Al imprimir
  se despliegan todas las secciones. Muestra: `docs/estadisticas-quini6-2026-12-20.pdf` (10 páginas; la muestra vieja se borró el 20/12).
- Excel reemplazado por PDF (decisión del usuario). `npm test`: 31 tests OK.

**Próximo paso**: (hecho en etapa 4).

## 2026-12-19 · Etapa 2: actualización automática
**Hecho**
- `POST /api/actualizar` (botón en "Estadísticas"): por juego busca sorteos posteriores al último del CSV,
  valida (numeración seguida, fechas, 6/15 números válidos), respalda y agrega arriba. Si un juego falla, los otros siguen.
- Ganadores: Quini 6 de la misma página; Loto Plus de c5n y Telekino de diariouno **solo si los números de la nota
  coinciden**. Si no hay nota válida queda `?` y en cada actualización se reintenta (últimos 6 sorteos).
- Verificado: borrando los últimos 8 sorteos de una copia, los recrea idénticos (Quini y Loto); en Telekino pone `?`
  donde el CSV original tenía `I` (vacante deducida: el actualizador no deduce). Segunda corrida: sin cambios.
- Regresión contra todo el histórico: Quini 105/105 iguales; Loto 86/105 (el resto: nota inexistente o con errores);
  Telekino 43/52.
- Revisión adversarial (2 lentes: integridad de CSV y datos falsos aceptados): 13 hallazgos corregidos, cada uno
  con test que lo reproduce (`R*` y `P*` en `test/actualizar.test.js`). Entre ellos: renglón de 6 aciertos que tomaba el
  monto del de 5, completar que podía pisar datos, fechas imposibles, monto "5,000,000", premio de otra nota.
  Aceptado sin cambio: el Rekino guarda los ganadores del nivel que pagó (15, o 14 si nadie acertó 15).
- `npm test`: 26 tests OK. Montos mal escritos en la fuente (ej. "$ 2.57.2821.792") quedan vacíos, no se inventan.

**Para el usuario (a confirmar)**
- Telekino paga de 15 a 12 aciertos: confirmado por el usuario y aplicado en `reglas.js`.
- Loto 3918: c5n dice 6 ganadores en Desquite; el CSV dice 0. Revisar con el extracto oficial.

**Próximo paso**: (hecho en etapa 3).

## 2026-12-19 · Etapa 1: control de boletas
**Hecho**
- App web sin dependencias (`npm start`, puerto 8080; desde el celular: la IP "Red local" que imprime).
- Control de boletas de los 3 juegos con los CSV de `data/`: grilla de números, Número Plus, modalidades
  jugadas, un sorteo o "todos los sorteos" (tabla; tocar una fila abre el detalle).
- Historial en `localStorage` (solo en el dispositivo, máx. 100, sin datos personales).
- Botón "Actualizar estadísticas": existe, pero `POST /api/actualizar` responde 501 (pendiente).
- `npm test`: 10 tests de `control.js` con sorteos reales, todos OK.

**Reglas a confirmar con el usuario** (están en `public/js/reglas.js`)
1. Loto Plus Match paga 6, 5 y 4 aciertos: **confirmado** por el usuario (19/12/2026).
2. Pozo Extra del Quini 6: Tradicional (incluye La Segunda) + Revancha: **confirmado** (19/12/2026). Tradicional y La Segunda van en una sola casilla.
3b. Loto Plus: la apuesta incluye siempre las 4 modalidades (confirmado): la app no muestra casillas de modalidades.
3. Número Plus: paga con 6 aciertos en Tradicional, Match, Desquite **o Sale o Sale** + dígito Plus: **confirmado** (19/12/2026).
4. Rekino con 14 aciertos: se muestra "posible premio" porque el CSV no dice si hubo ganadores de 15.
5. Telekino en Río Negro: elegir 3 de los 15 números (no implementado).
6. Montos de 5 y 4 aciertos: no están en los CSV; se remite al extracto oficial.

**Próximo paso**
- (Hecho en etapa 2.)
- Etapa 3: estadísticas (portar `referencia/analisis_*.py` a JS) y exportar Excel.
