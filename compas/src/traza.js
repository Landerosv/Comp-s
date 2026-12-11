// Traza del AFD léxico: qué estados recorre el autómata para reconocer cada lexema.
// Reproduce paso a paso lo que hace tokenizar() (lexer.js) con la MISMA función δ de automata.js,
// pero guardando cada transición, el último estado de aceptación y el retroceso.
// La usan la interfaz (pestaña Autómata) y tabla.mjs (numeración q0..q20).
import { T, RESERVADAS } from './tokens.js';
import { E, ACEPTACION, transicion } from './automata.js';

// Estado del código -> número q del diagrama (AFD 9 del equipo). Los 10 símbolos de un carácter son q20.
export const Q = Object.freeze({
  [E.INICIO]: 0, [E.ID]: 1, [E.NOTA_L]: 2, [E.NOTA_ALT]: 3, [E.NOTA_FIN]: 4, [E.ENTERO]: 5,
  [E.FRAC_SL]: 6, [E.FRAC_DEN]: 7, [E.TEMPO_PT]: 8, [E.TEMPO_DEC]: 9, [E.TEMPO_B]: 10,
  [E.TEMPO_P]: 11, [E.TEMPO_FIN]: 12, [E.CAD]: 13, [E.CAD_FIN]: 14, [E.MENOS]: 15, [E.FLECHA]: 16,
  [E.BARRA]: 17, [E.COMENT]: 18, [E.ESPACIO]: 19,
  [E.OP_MAS]: 20, [E.OP_ASIGNA]: 20, [E.OP_MENOR]: 20, [E.OP_MAYOR]: 20,
  [E.DEL_LLAVE_ABRE]: 20, [E.DEL_LLAVE_CIERRA]: 20, [E.DEL_PAREN_ABRE]: 20, [E.DEL_PAREN_CIERRA]: 20,
  [E.DEL_COMA]: 20, [E.DEL_PUNTO_COMA]: 20,
});
export const NUM_ESTADOS = 21;

// Qué reconoce cada estado de aceptación del diagrama.
export const ETIQUETA_Q = Object.freeze({
  1: 'ID / PR', 4: 'LIT_NOTA', 5: 'LIT_ENTERO', 7: 'LIT_FRACCION', 12: 'LIT_TEMPO',
  14: 'LIT_CADENA', 15: 'OP_MENOS', 16: 'OP_FLECHA', 18: 'AUX_COMENTARIO', 19: 'AUX_ESPACIO',
  20: 'OP / DEL (1 car.)',
});

// Aristas del diagrama con su etiqueta. test/traza.test.js comprueba que coinciden con δ.
export const ARISTAS = Object.freeze([
  { de: 0, a: 1, etiqueta: 'a-z, _' },
  { de: 0, a: 2, etiqueta: 'A-G' },
  { de: 0, a: 5, etiqueta: '1-9' },
  { de: 0, a: 13, etiqueta: '"' },
  { de: 0, a: 15, etiqueta: '-' },
  { de: 0, a: 17, etiqueta: '/' },
  { de: 0, a: 19, etiqueta: '␣ \\t \\r \\n' },
  { de: 0, a: 20, etiqueta: '+ = < > { } ( ) , ;' },
  { de: 1, a: 1, etiqueta: 'a-z A-Z 0-9 _' },
  { de: 2, a: 3, etiqueta: '#, b' },
  { de: 2, a: 4, etiqueta: '0-9' },
  { de: 3, a: 4, etiqueta: '0-9' },
  { de: 5, a: 5, etiqueta: '0-9' },
  { de: 5, a: 6, etiqueta: '/' },
  { de: 5, a: 8, etiqueta: '.' },
  { de: 5, a: 10, etiqueta: 'b' },
  { de: 6, a: 7, etiqueta: '1-9' },
  { de: 7, a: 7, etiqueta: '0-9' },
  { de: 8, a: 9, etiqueta: '0-9' },
  { de: 9, a: 9, etiqueta: '0-9' },
  { de: 9, a: 10, etiqueta: 'b' },
  { de: 10, a: 11, etiqueta: 'p' },
  { de: 11, a: 12, etiqueta: 'm' },
  { de: 13, a: 13, etiqueta: 'todo menos " y \\n' },
  { de: 13, a: 14, etiqueta: '"' },
  { de: 15, a: 16, etiqueta: '>' },
  { de: 17, a: 18, etiqueta: '/' },
  { de: 18, a: 18, etiqueta: 'todo menos \\n' },
  { de: 19, a: 19, etiqueta: '␣ \\t \\r \\n' },
]);

const caracterEn = (texto, pos) => String.fromCodePoint(texto.codePointAt(pos));

// Ejecuta el AFD desde `inicio` y devuelve el recorrido completo:
//   pasos:    [{ desde, caracter, hacia, posicion }]  (hacia = null: no hubo transición y se detuvo)
//   aceptado: índice del paso que dejó al autómata en su último estado de aceptación (o null)
//   fin:      dónde termina el lexema (tras el retroceso); retroceso: caracteres leídos de más
//   tipo:     token reconocido (con el desempate de reservadas) o AUX_ERROR
export function trazarLexema(texto, inicio) {
  const pasos = [];
  let estado = E.INICIO, pos = inicio, aceptado = null, fin = null, tipo = null;
  while (pos < texto.length) {
    const c = caracterEn(texto, pos);
    const sig = transicion(estado, c);
    pasos.push({ desde: Q[estado], caracter: c, hacia: sig === undefined ? null : Q[sig], posicion: pos });
    if (sig === undefined) break;
    estado = sig;
    pos += c.length;
    if (ACEPTACION.has(estado)) { aceptado = pasos.length - 1; fin = pos; tipo = ACEPTACION.get(estado); }
  }
  let reservada = false;
  if (aceptado === null) {                         // ningún patrón: error léxico de un carácter
    tipo = T.AUX_ERROR;
    fin = inicio + caracterEn(texto, inicio).length;
  }
  const lexema = texto.slice(inicio, fin);
  if (tipo === T.ID && RESERVADAS.has(lexema)) { tipo = RESERVADAS.get(lexema); reservada = true; }
  const leidos = pasos.filter((p) => p.hacia !== null).length;
  return { inicio, fin, lexema, tipo, reservada, pasos, aceptado,
           qFinal: aceptado === null ? null : pasos[aceptado].hacia,
           retroceso: aceptado === null ? 0 : leidos - (aceptado + 1) };
}

// Traza de todo el texto, lexema por lexema (incluye espacios y comentarios, que el lexer descarta).
export function trazarTexto(texto) {
  const r = [];
  for (let pos = 0; pos < texto.length; ) {
    const t = trazarLexema(texto, pos);
    r.push(t);
    pos = t.fin;
  }
  return r;
}
