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
