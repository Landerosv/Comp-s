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
const DEVOLVER = 'Devolver token';
export const ACCION = Object.freeze({
  PR_TEMPO: DEVOLVER, PR_COMPAS: DEVOLVER, PR_PATRON: DEVOLVER, PR_PISTA: DEVOLVER, PR_TOCAR: DEVOLVER,
  PR_REPETIR: DEVOLVER, PR_SILENCIO: DEVOLVER, PR_FORTE: DEVOLVER, PR_MEDIO: DEVOLVER, PR_SUAVE: DEVOLVER,
  ID: 'Buscar el lexema en la tabla de reservadas: si está, devolver la palabra reservada; si no, insertarlo en la tabla de símbolos (si no estaba) y devolver ID con el número de su fila',
  LIT_NOTA: 'Devolver token con el lexema',
  LIT_FRACCION: 'Devolver token con numerador y denominador',
  LIT_TEMPO: 'Devolver token con el valor numérico',
  LIT_ENTERO: 'Devolver token con el valor',
  LIT_CADENA: 'Devolver token sin las comillas',
  OP_FLECHA: DEVOLVER, OP_MAS: DEVOLVER, OP_MENOS: DEVOLVER, OP_ASIGNA: DEVOLVER, OP_MENOR: DEVOLVER, OP_MAYOR: DEVOLVER,
  DEL_LLAVE_ABRE: DEVOLVER, DEL_LLAVE_CIERRA: DEVOLVER, DEL_PAREN_ABRE: DEVOLVER, DEL_PAREN_CIERRA: DEVOLVER,
  DEL_COMA: DEVOLVER, DEL_PUNTO_COMA: DEVOLVER,
  AUX_ESPACIO: 'Ignorar', AUX_COMENTARIO: 'Ignorar',
  AUX_ERROR: 'Reportar error léxico con línea y columna, y continuar',
  TK_FNA: 'Fin de entrada: devolver TK_FNA',
});
