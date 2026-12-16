// Tabla de símbolos: la crea el léxico (una fila por cada lexema que reconoce) y el sintáctico
// la recorre fila por fila para validar la gramática.
export class TablaSimbolos {
  constructor() {
    this.filas = [];     // # | Token | Lexema | Valor | Renglón | Columna
    this.fin = null;     // TK_FNA: marca el final para el sintáctico (no es un lexema, no se muestra)
  }

  // Léxico: guarda el lexema reconocido y le asigna su número de fila.
  agregar(token) {
    token.numero = this.filas.length + 1;
    this.filas.push(token);
    return token;
  }

  // Léxico: al terminar el texto, marca el final.
  cerrar(token) {
    this.fin = token;
  }

  // Sintáctico: la secuencia que recorre (todas las filas y, al final, TK_FNA).
  recorrido() {
    return [...this.filas, this.fin];
  }
}
