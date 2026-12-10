// Gramática de Compás como DATOS. Es la única fuente de verdad del sintáctico:
// de aquí se calculan FIRST/FOLLOW, la tabla M, los diagramas y la verificación LL(1).
//
// Convención: cada regla es una lista de alternativas; cada alternativa es una lista de símbolos.
//   - Un símbolo que es clave de `reglas` es un NO TERMINAL (string, p. ej. 'Evento').
//   - Cualquier otro símbolo es un TERMINAL y debe ser un tipo de token del lexer (T.xxx).
//   - Una alternativa vacía [] es la producción ε.
import { T } from './tokens.js';

export const GRAMATICA = Object.freeze({
  inicio: 'Programa',
  fin: T.TK_FNA,                       // el marcador de fin de entrada ($) es el token de fin de archivo
  reglas: {
    Programa:      [['Declaraciones']],
    Declaraciones: [['Declaracion', 'Declaraciones'], []],
    Declaracion: [
      [T.PR_TEMPO, T.OP_ASIGNA, T.LIT_TEMPO, T.DEL_PUNTO_COMA],
      [T.PR_COMPAS, T.OP_ASIGNA, T.LIT_FRACCION, T.DEL_PUNTO_COMA],
      [T.PR_PATRON, T.ID, T.DEL_LLAVE_ABRE, 'ListaPatron', T.DEL_LLAVE_CIERRA],
      [T.PR_PISTA, T.ID, 'NombrePista', T.DEL_LLAVE_ABRE, 'ListaPista', T.DEL_LLAVE_CIERRA],
    ],
    NombrePista:   [[T.LIT_CADENA], []],

    // --- Dentro de un patrón ---
    ListaPatron:   [['InstrPatron', 'ListaPatron'], []],
    InstrPatron: [
      ['Evento', 'MasEventos', T.DEL_PUNTO_COMA],
      ['Dinamica', 'Cambio', 'Dinamica', T.DEL_PUNTO_COMA],
    ],
    MasEventos:    [[T.DEL_COMA, 'Evento', 'MasEventos'], []],
    Evento: [
      [T.LIT_NOTA, T.LIT_FRACCION, 'DinamicaOpc'],
      [T.PR_SILENCIO, T.LIT_FRACCION],
    ],
    DinamicaOpc:   [['Dinamica'], []],
    Dinamica:      [[T.PR_FORTE], [T.PR_MEDIO], [T.PR_SUAVE]],
    Cambio:        [[T.OP_MENOR], [T.OP_MAYOR]],

    // --- Dentro de una pista ---
    ListaPista:    [['InstrPista', 'ListaPista'], []],
    InstrPista: [
      [T.PR_TOCAR, T.ID, 'Transposicion', T.DEL_PUNTO_COMA],
      [T.PR_REPETIR, T.LIT_ENTERO, T.DEL_LLAVE_ABRE, 'ListaPista', T.DEL_LLAVE_CIERRA],
      [T.PR_TEMPO, T.OP_ASIGNA, T.LIT_TEMPO, 'CambioTempo', T.DEL_PUNTO_COMA],
    ],
    Transposicion: [['Signo', T.LIT_ENTERO], []],
    Signo:         [[T.OP_MAS], [T.OP_MENOS]],
    CambioTempo:   [[T.OP_FLECHA, T.LIT_TEMPO], []],
  },
});
