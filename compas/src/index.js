import { tokenizar } from './lexer.js';
import { analizarSintactico } from './parser.js';
export { tokenizar, analizarSintactico };
export { TablaSimbolos, buscarSimbolo, filasSimbolos } from './simbolos.js';
export { T, ACCION, CATEGORIA, CATALOGO } from './tokens.js';
export { arbolATexto } from './arbol.js';

// Lexer + parser en un solo paso.
export function analizar(texto) {
  // El léxico crea la tabla de símbolos; el sintáctico la recibe y la completa.
  const { tokens, errores: erroresLexicos, tablaSimbolos } = tokenizar(texto);
  const s = analizarSintactico(tokens, tablaSimbolos);
  // Las reservadas mal escritas las detecta el sintáctico (necesita el contexto), pero también son
  // errores léxicos: se agregan a esa lista, en orden de posición.
  // Los mensajes del lexer van en el mismo orden que sus tokens AUX_ERROR (de ahí sale su posición).
  const tokensError = tokens.filter((t) => t.tipo === 'AUX_ERROR');
  const detallesLexicos = [
    ...erroresLexicos.map((mensaje, i) => ({ mensaje, linea: tokensError[i].linea, columna: tokensError[i].columna,
                                             inicio: tokensError[i].inicio, fin: tokensError[i].fin })),
    ...s.reservadasMalEscritas,
  ].sort((a, b) => a.inicio - b.inicio);
  return { tokens, erroresLexicos: detallesLexicos.map((d) => d.mensaje), detallesLexicos,
           arbol: s.arbol, completo: s.completo, erroresSintacticos: s.errores,
           detallesSintacticos: s.detalles, produccionesUsadas: s.produccionesUsadas,
           tablaSimbolos: s.tablaSimbolos, derivacion: s.derivacion };
}
