// Definición de cada juego y qué paga cada modalidad. Es el único lugar para ajustar reglas.
// paga: aciertos con premio (el primero es el premio mayor).
// pagaMaximo: columna con los aciertos que pagó ese sorteo (Siempre Sale / Sale o Sale).
// gan / pozo: columnas del CSV con ganadores y pozo del premio mayor.
// pre: prefijo de las columnas de niveles menores ({pre}_ganadores_{k}, {pre}_premio_{k}: premio por ganador).
// premio: columna con el premio por ganador (Siempre Sale, Sale o Sale, Pozo Extra).
// Confirmado por el usuario: Telekino 15 a 12; Match 6-5-4.
// Confirmado: Pozo Extra exige Tradicional (que incluye La Segunda) + Revancha.
// Confirmado: el Número Plus paga solo con 6 aciertos en cualquier modalidad (Tradicional, Match, Desquite o
// Sale o Sale) y el dígito Plus acertado.
export const JUEGOS = {
  quini6: {
    nombre: 'Quini 6', min: 0, max: 45, cantidad: 6, dias: [3, 0], hora: '21:15', // días de sorteo (0 = domingo … 3 = miércoles) y hora argentina
    modalidades: [
      { clave: 'tradicional', nombre: 'Tradicional', paga: [6, 5, 4], gan: 'trad_ganadores_6', pozo: 'trad_pozo_6', pre: 'trad' },
      { clave: 'la_segunda', nombre: 'La Segunda', paga: [6, 5, 4], gan: 'seg_ganadores_6', pozo: 'seg_pozo_6', pre: 'seg' },
      { clave: 'revancha', nombre: 'Revancha', paga: [6], gan: 'rev_ganadores_6', pozo: 'rev_pozo_6' },
      { clave: 'siempre_sale', nombre: 'Siempre Sale', pagaMaximo: 'ss_aciertos', gan: 'ss_ganadores', premio: 'ss_premio' },
    ],
    // La boleta del Tradicional ya incluye La Segunda: se marcan juntas.
    juntas: [['tradicional', 'la_segunda']],
    extra: { nombre: 'Pozo Extra', de: ['tradicional', 'la_segunda', 'revancha'], gan: 'extra_ganadores', premio: 'extra_premio' },
  },
  lotoplus: {
    // La apuesta incluye siempre las 4 modalidades (confirmado por el usuario): no se eligen.
    fijas: true,
    nombre: 'Loto Plus', min: 0, max: 45, cantidad: 6, dias: [3, 6], hora: '22:00', plus: { min: 0, max: 9, con: ['tradicional', 'match', 'desquite', 'sale_o_sale'] },
    modalidades: [
      { clave: 'tradicional', nombre: 'Tradicional', paga: [6, 5, 4], gan: 'trad_ganadores_6', pozo: 'trad_pozo_6', pre: 'trad' },
      { clave: 'match', nombre: 'Match', paga: [6, 5, 4], gan: 'match_ganadores_6', pozo: 'match_pozo_6', pre: 'match' },
      { clave: 'desquite', nombre: 'Desquite', paga: [6], gan: 'desq_ganadores_6', pozo: 'desq_pozo_6' },
      { clave: 'sale_o_sale', nombre: 'Sale o Sale', pagaMaximo: 'sos_aciertos', gan: 'sos_ganadores', premio: 'sos_premio' },
    ],
  },
  telekino: {
    nombre: 'Telekino', min: 1, max: 25, cantidad: 15, dias: [0], hora: '16:30',
    modalidades: [
      { clave: 'telekino', nombre: 'Telekino', paga: [15, 14, 13, 12], gan: 'telekino_ganadores_15', pozo: 'telekino_premio_15', pre: 'telekino' },
      { clave: 'rekino', nombre: 'Rekino', rekino: true, gan: 'rekino_ganadores', premioCu: 'rekino_premio_cu' },
    ],
  },
};
