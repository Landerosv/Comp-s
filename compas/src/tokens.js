// Tipos de token (mismos nombres que la especificación aprobada).
export const T = Object.freeze({
  PR_TEMPO: 'PR_TEMPO', PR_COMPAS: 'PR_COMPAS', PR_PATRON: 'PR_PATRON',
  PR_PISTA: 'PR_PISTA', PR_TOCAR: 'PR_TOCAR', PR_REPETIR: 'PR_REPETIR',
  PR_SILENCIO: 'PR_SILENCIO', PR_FORTE: 'PR_FORTE', PR_MEDIO: 'PR_MEDIO',
  PR_SUAVE: 'PR_SUAVE',
  ID: 'ID',
  LIT_NOTA: 'LIT_NOTA', LIT_FRACCION: 'LIT_FRACCION', LIT_TEMPO: 'LIT_TEMPO',
  LIT_ENTERO: 'LIT_ENTERO', LIT_CADENA: 'LIT_CADENA',
  OP_FLECHA: 'OP_FLECHA', OP_MAS: 'OP_MAS', OP_MENOS: 'OP_MENOS',
  OP_ASIGNA: 'OP_ASIGNA', OP_MENOR: 'OP_MENOR', OP_MAYOR: 'OP_MAYOR',
  DEL_LLAVE_ABRE: 'DEL_LLAVE_ABRE', DEL_LLAVE_CIERRA: 'DEL_LLAVE_CIERRA',
  DEL_PAREN_ABRE: 'DEL_PAREN_ABRE', DEL_PAREN_CIERRA: 'DEL_PAREN_CIERRA',
  DEL_COMA: 'DEL_COMA', DEL_PUNTO_COMA: 'DEL_PUNTO_COMA',
  AUX_ESPACIO: 'AUX_ESPACIO', AUX_COMENTARIO: 'AUX_COMENTARIO',
  AUX_ERROR: 'AUX_ERROR',
  TK_FNA: 'TK_FNA',
});

// Tabla de reservadas: se consulta DESPUÉS de reconocer un ID (desempate).
export const RESERVADAS = new Map([
  ['tempo', T.PR_TEMPO], ['compas', T.PR_COMPAS], ['patron', T.PR_PATRON],
  ['pista', T.PR_PISTA], ['tocar', T.PR_TOCAR], ['repetir', T.PR_REPETIR],
  ['silencio', T.PR_SILENCIO], ['forte', T.PR_FORTE], ['medio', T.PR_MEDIO],
  ['suave', T.PR_SUAVE],
]);

// Acción del analizador léxico para cada token (columna "Acción" de la tabla de tokens del PDF).
const GUARDAR = (tipo, extra = '') => `Guardar en la tabla de símbolos y devolver ${tipo}${extra}`;
export const ACCION = Object.freeze({
  ...Object.fromEntries([...RESERVADAS.values()].map((t) => [t, GUARDAR(t)])),
  ID: 'Buscar el lexema en las palabras reservadas: si está, devolver la reservada; si no, guardar en la tabla de símbolos y devolver ID',
  LIT_NOTA: GUARDAR('LIT_NOTA', ' con la nota'),
  LIT_FRACCION: GUARDAR('LIT_FRACCION', ' con numerador y denominador'),
  LIT_TEMPO: GUARDAR('LIT_TEMPO', ' con su valor'),
  LIT_ENTERO: GUARDAR('LIT_ENTERO', ' con su valor'),
  LIT_CADENA: GUARDAR('LIT_CADENA', ' con el texto sin comillas'),
  ...Object.fromEntries(['OP_FLECHA', 'OP_MAS', 'OP_MENOS', 'OP_ASIGNA', 'OP_MENOR', 'OP_MAYOR',
    'DEL_LLAVE_ABRE', 'DEL_LLAVE_CIERRA', 'DEL_PAREN_ABRE', 'DEL_PAREN_CIERRA', 'DEL_COMA', 'DEL_PUNTO_COMA']
    .map((t) => [t, GUARDAR(t)])),
  AUX_ESPACIO: 'Ignorar', AUX_COMENTARIO: 'Ignorar',
  AUX_ERROR: 'Reportar error léxico con línea y columna, y continuar',
  TK_FNA: 'Fin de entrada: devolver TK_FNA',
});

// ---------- Catálogo de tokens (pestaña Tokens; misma tabla que el documento) ----------
export const CATEGORIA = Object.freeze({
  ...Object.fromEntries([...RESERVADAS.values()].map((t) => [t, 'Palabra reservada'])),
  ID: 'Identificador',
  LIT_NOTA: 'Literal', LIT_FRACCION: 'Literal', LIT_TEMPO: 'Literal', LIT_ENTERO: 'Literal', LIT_CADENA: 'Literal',
  OP_FLECHA: 'Operador', OP_MAS: 'Operador', OP_MENOS: 'Operador', OP_ASIGNA: 'Operador', OP_MENOR: 'Operador', OP_MAYOR: 'Operador',
  DEL_LLAVE_ABRE: 'Delimitador', DEL_LLAVE_CIERRA: 'Delimitador', DEL_PAREN_ABRE: 'Delimitador',
  DEL_PAREN_CIERRA: 'Delimitador', DEL_COMA: 'Delimitador', DEL_PUNTO_COMA: 'Delimitador',
  AUX_ESPACIO: 'Auxiliar', AUX_COMENTARIO: 'Auxiliar', AUX_ERROR: 'Error léxico',
  TK_FNA: 'Fin de entrada',
});

// Patrón (ER), ejemplo y descripción de cada token, como en la tabla de tokens del documento.
export const CATALOGO = Object.freeze([
  ...[...RESERVADAS].map(([lexema, t]) => [t, lexema, lexema, {
    tempo: 'Declara o cambia la velocidad de la pieza', compas: 'Declara el compás de la pieza',
    patron: 'Inicia la definición de un patrón de notas', pista: 'Inicia una pista que organiza patrones',
    tocar: 'Invoca un patrón dentro de una pista', repetir: 'Repite un bloque un número de veces',
    silencio: 'Indica una pausa con duración', forte: 'Dinámica fuerte', medio: 'Dinámica intermedia', suave: 'Dinámica suave',
  }[lexema]]),
  ['ID', '[a-z_][a-zA-Z0-9_]*', 'melodia, piano, coro_2', 'Nombre de un patrón o pista definido por el usuario'],
  ['LIT_NOTA', '[A-G][#b]?[0-9]', 'C4, F#3, Bb2', 'Nota musical: letra, alteración opcional y octava'],
  ['LIT_FRACCION', '[1-9][0-9]*/[1-9][0-9]*', '1/4, 3/16, 4/4', 'Duración de una nota o compás, expresada como fracción'],
  ['LIT_TEMPO', '[1-9][0-9]*(\\.[0-9]+)?bpm', '120bpm, 97.5bpm', 'Velocidad en pulsos por minuto; admite decimales'],
  ['LIT_ENTERO', '[1-9][0-9]*', '4, 120', 'Número entero positivo, como repeticiones o semitonos'],
  ['LIT_CADENA', '"[^"\\n]*"', '"Intro"', 'Texto entre comillas, como el nombre de una pista'],
  ['OP_FLECHA', '->', '->', 'Cambio gradual de un tempo a otro'],
  ['OP_MAS', '+', '+', 'Transpone un patrón hacia arriba, en semitonos'],
  ['OP_MENOS', '-', '-', 'Transpone un patrón hacia abajo, en semitonos'],
  ['OP_ASIGNA', '=', '=', 'Asigna un valor al tempo o al compás'],
  ['OP_MENOR', '<', '<', 'Crescendo: la dinámica aumenta'],
  ['OP_MAYOR', '>', '>', 'Decrescendo: la dinámica disminuye'],
  ['DEL_LLAVE_ABRE', '{', '{', 'Abre un bloque (patrón, pista o repetición)'],
  ['DEL_LLAVE_CIERRA', '}', '}', 'Cierra un bloque'],
  ['DEL_PAREN_ABRE', '(', '(', 'Abre un agrupamiento (previsto para la gramática)'],
  ['DEL_PAREN_CIERRA', ')', ')', 'Cierra un agrupamiento'],
  ['DEL_COMA', ',', ',', 'Separa notas dentro de un patrón'],
  ['DEL_PUNTO_COMA', ';', ';', 'Termina una instrucción'],
  ['AUX_ESPACIO', '[ \\t\\r\\n]+', 'espacios, tabuladores, saltos de línea', 'Separa lexemas; no genera token'],
  ['AUX_COMENTARIO', '//[^\\n]*', '// Pieza de prueba', 'Comentario de línea; se ignora hasta el fin de la línea'],
  ['AUX_ERROR', 'cualquier carácter que no coincida con los patrones anteriores', '@, $', 'Carácter que no puede formar un token válido en esa posición'],
].map(([token, patron, ejemplo, descripcion]) => Object.freeze({
  token, categoria: CATEGORIA[token], patron, ejemplo, accion: ACCION[token], descripcion,
})));
