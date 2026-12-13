import { tokenizar } from './lexer.js';
import { analizarSintactico } from './parser.js';
import { construirTablaSimbolos } from './simbolos.js';
export { tokenizar, analizarSintactico, construirTablaSimbolos };
export { buscarSimbolo } from './simbolos.js';
export { T, ACCION } from './tokens.js';
export { arbolATexto } from './arbol.js';

// Lexer + parser en un solo paso.
export function analizar(texto) {
  const { tokens, errores: erroresLexicos } = tokenizar(texto);
  const s = analizarSintactico(tokens);
  return { tokens, erroresLexicos, arbol: s.arbol, completo: s.completo, erroresSintacticos: s.errores,
           detallesSintacticos: s.detalles, produccionesUsadas: s.produccionesUsadas,
           tablaSimbolos: construirTablaSimbolos(s.arbol) };
}
