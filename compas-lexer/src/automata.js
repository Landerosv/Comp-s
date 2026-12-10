import { T } from './tokens.js';
import { esDigito, esDigitoNoCero, esNotaBase, esMinuscula, esLetra, esBlanco } from './clases.js';

// ---- Estados (PARTE 1: números, fracciones, tempo y notas) ----
export const E = Object.freeze({
  INICIO: 'INICIO',
  ENTERO: 'ENTERO',          // acepta LIT_ENTERO
  FRAC_SL: 'FRAC_SL',        // leyó "n/"  (no acepta)
  FRAC_DEN: 'FRAC_DEN',      // acepta LIT_FRACCION
  TEMPO_PT: 'TEMPO_PT',      // leyó "n."  (no acepta)
  TEMPO_DEC: 'TEMPO_DEC',    // leyó "n.d" (no acepta)
  TEMPO_B: 'TEMPO_B',        // leyó "...b"
  TEMPO_P: 'TEMPO_P',        // leyó "...bp"
  TEMPO_FIN: 'TEMPO_FIN',    // acepta LIT_TEMPO
  NOTA_L: 'NOTA_L',          // leyó letra A-G (no acepta)
  NOTA_ALT: 'NOTA_ALT',      // leyó letra + # o b (no acepta)
  NOTA_FIN: 'NOTA_FIN',      // acepta LIT_NOTA
  ID: 'ID',                  // acepta ID (o reservada, se decide en el lexer)
  // --- PARTE 3 ---
  MENOS: 'MENOS',            // acepta OP_MENOS; con '>' sigue a FLECHA
  FLECHA: 'FLECHA',          // acepta OP_FLECHA
  BARRA: 'BARRA',            // leyó '/' (no acepta: una '/' sola es error)
  COMENT: 'COMENT',          // acepta AUX_COMENTARIO
  CAD: 'CAD',                // dentro de una cadena (no acepta: falta la comilla de cierre)
  CAD_FIN: 'CAD_FIN',        // acepta LIT_CADENA
  ESPACIO: 'ESPACIO',        // acepta AUX_ESPACIO
  // Un estado final por cada símbolo de un solo carácter (mismo nombre que su token)
  OP_MAS: 'OP_MAS', OP_ASIGNA: 'OP_ASIGNA', OP_MENOR: 'OP_MENOR', OP_MAYOR: 'OP_MAYOR',
  DEL_LLAVE_ABRE: 'DEL_LLAVE_ABRE', DEL_LLAVE_CIERRA: 'DEL_LLAVE_CIERRA',
  DEL_PAREN_ABRE: 'DEL_PAREN_ABRE', DEL_PAREN_CIERRA: 'DEL_PAREN_CIERRA',
  DEL_COMA: 'DEL_COMA', DEL_PUNTO_COMA: 'DEL_PUNTO_COMA',
});

// Estados de aceptación y el token que reconocen.
export const ACEPTACION = new Map([
  [E.ENTERO, T.LIT_ENTERO],
  [E.FRAC_DEN, T.LIT_FRACCION],
  [E.TEMPO_FIN, T.LIT_TEMPO],
  [E.NOTA_FIN, T.LIT_NOTA],
  [E.ID, T.ID],
  [E.MENOS, T.OP_MENOS],
  [E.FLECHA, T.OP_FLECHA],
  [E.COMENT, T.AUX_COMENTARIO],
  [E.CAD_FIN, T.LIT_CADENA],
  [E.ESPACIO, T.AUX_ESPACIO],
  [E.OP_MAS, T.OP_MAS], [E.OP_ASIGNA, T.OP_ASIGNA],
  [E.OP_MENOR, T.OP_MENOR], [E.OP_MAYOR, T.OP_MAYOR],
  [E.DEL_LLAVE_ABRE, T.DEL_LLAVE_ABRE], [E.DEL_LLAVE_CIERRA, T.DEL_LLAVE_CIERRA],
  [E.DEL_PAREN_ABRE, T.DEL_PAREN_ABRE], [E.DEL_PAREN_CIERRA, T.DEL_PAREN_CIERRA],
  [E.DEL_COMA, T.DEL_COMA], [E.DEL_PUNTO_COMA, T.DEL_PUNTO_COMA],
]);

// Símbolos de un solo carácter: desde INICIO van directo a su estado final.
const SIMBOLOS = new Map([
  ['+', E.OP_MAS], ['=', E.OP_ASIGNA], ['<', E.OP_MENOR], ['>', E.OP_MAYOR],
  ['{', E.DEL_LLAVE_ABRE], ['}', E.DEL_LLAVE_CIERRA],
  ['(', E.DEL_PAREN_ABRE], [')', E.DEL_PAREN_CIERRA],
  [',', E.DEL_COMA], [';', E.DEL_PUNTO_COMA],
]);

// Función de transición δ(estado, carácter) -> estado | undefined.
// undefined = no hay transición (el autómata se detiene).
export function transicion(estado, c) {
  switch (estado) {
    case E.INICIO:
      if (esDigitoNoCero(c)) return E.ENTERO;   // el 0 NO entra: así 007 falla en cada 0
      if (esNotaBase(c)) return E.NOTA_L;
      if (esMinuscula(c) || c === '_') return E.ID;
      if (c === '"') return E.CAD;
      if (c === '/') return E.BARRA;
      if (c === '-') return E.MENOS;
      if (esBlanco(c)) return E.ESPACIO;
      return SIMBOLOS.get(c);   // undefined si no es un símbolo -> error léxico
    case E.ENTERO:
      if (esDigito(c)) return E.ENTERO;
      if (c === '/') return E.FRAC_SL;
      if (c === '.') return E.TEMPO_PT;
      if (c === 'b') return E.TEMPO_B;
      return undefined;
    case E.FRAC_SL:
      return esDigitoNoCero(c) ? E.FRAC_DEN : undefined;
    case E.FRAC_DEN:
      return esDigito(c) ? E.FRAC_DEN : undefined;
    case E.TEMPO_PT:
      return esDigito(c) ? E.TEMPO_DEC : undefined;
    case E.TEMPO_DEC:
      if (esDigito(c)) return E.TEMPO_DEC;
      if (c === 'b') return E.TEMPO_B;
      return undefined;
    case E.TEMPO_B:
      return c === 'p' ? E.TEMPO_P : undefined;
    case E.TEMPO_P:
      return c === 'm' ? E.TEMPO_FIN : undefined;
    case E.NOTA_L:
      if (c === '#' || c === 'b') return E.NOTA_ALT;
      if (esDigito(c)) return E.NOTA_FIN;
      return undefined;
    case E.NOTA_ALT:
      return esDigito(c) ? E.NOTA_FIN : undefined;
    case E.MENOS:
      return c === '>' ? E.FLECHA : undefined;
    case E.BARRA:
      return c === '/' ? E.COMENT : undefined;   // solo "//" es comentario
    case E.COMENT:
      return c !== '\n' ? E.COMENT : undefined;  // hasta el fin de línea
    case E.CAD:
      if (c === '"') return E.CAD_FIN;
      return c !== '\n' ? E.CAD : undefined;     // la cadena no cruza líneas
    case E.ESPACIO:
      return esBlanco(c) ? E.ESPACIO : undefined;
    case E.ID:
      return (esLetra(c) || esDigito(c) || c === '_') ? E.ID : undefined;
    default:
      return undefined; // estados finales sin salida
  }
}
