// Tabla de símbolos de Compás.
//
// 1. TABLA DE SÍMBOLOS (la que se muestra): filasSimbolos(tokens), al final de este archivo.
//    Una fila por cada lexema que reconoce el léxico, en orden:
//
//      # | Token | Lexema | Valor | Renglón | Columna
//
//    El sintáctico recorre esta misma secuencia para validar la gramática.
//
// 2. REGISTRO INTERNO DE NOMBRES (clase TablaSimbolos; no se muestra).
//    - LÉXICO: con cada lexema consulta el registro; las palabras con forma de identificador se
//      resuelven aquí (palabra reservada o ID). El token ID lleva en `simbolo` su número de fila.
//    - SINTÁCTICO: lo completa conforme reconoce cada construcción:
//      `patron melodia { ... }` -> tipo patrón y posición de la declaración; `pista piano` -> tipo
//      pista; `tocar melodia;` -> un uso de esa fila.
//    - SEMÁNTICO (etapa siguiente): lo consulta (nombres sin declarar, redeclarados, etc.).
import { RESERVADAS, T } from './tokens.js';

// Tipo con el que entra cada lexema que no tiene forma de identificador.
const TIPO = {
  [T.LIT_NOTA]: 'literal nota', [T.LIT_FRACCION]: 'literal fracción', [T.LIT_TEMPO]: 'literal tempo',
  [T.LIT_ENTERO]: 'literal entero', [T.LIT_CADENA]: 'literal cadena',
  [T.OP_FLECHA]: 'operador', [T.OP_MAS]: 'operador', [T.OP_MENOS]: 'operador',
  [T.OP_ASIGNA]: 'operador', [T.OP_MENOR]: 'operador', [T.OP_MAYOR]: 'operador',
  [T.DEL_LLAVE_ABRE]: 'delimitador', [T.DEL_LLAVE_CIERRA]: 'delimitador',
  [T.DEL_PAREN_ABRE]: 'delimitador', [T.DEL_PAREN_CIERRA]: 'delimitador',
  [T.DEL_COMA]: 'delimitador', [T.DEL_PUNTO_COMA]: 'delimitador',
};
const NOMBRES = new Set([T.ID, ...RESERVADAS.values()]);    // tokens con forma de identificador
const esNombre = (token) => NOMBRES.has(token);

const pos = (t) => ({ renglon: t.linea, columna: t.columna, inicio: t.inicio, fin: t.fin });

export class TablaSimbolos {
  constructor() {
    this.simbolos = [];     // las filas, en orden de inserción (numero = índice + 1)
    this.usos = [];         // cada `tocar`, para el semántico
    this.sinDefinir = [];   // usos de nombres que nadie declaró (se calcula al terminar el sintáctico)
  }

  // ---------- Fase léxica ----------
  // El léxico consulta la tabla con cada lexema que reconoce y recibe su fila.
  // `token.tipo` es lo que reconoció el autómata: ID para todo lo que tiene forma de identificador
  // (la fila dice si es una palabra reservada, fila.token = PR_..., o un identificador, fila.token = ID).
  consultar(token) {
    const tipo = token.tipo ?? T.ID;
    const nombre = esNombre(tipo);
    const previo = this.simbolos.find((s) => s.nombre === token.lexema && (nombre ? esNombre(s.token) : s.token === tipo));
    if (previo) return previo;
    if (nombre && RESERVADAS.has(token.lexema))                         // palabra reservada
      return this.#nueva({ nombre: token.lexema, tipo: 'palabra reservada', token: RESERVADAS.get(token.lexema), ...pos(token) });
    return this.#nueva({ nombre: token.lexema, tipo: nombre ? null : TIPO[tipo], token: nombre ? T.ID : tipo, ...pos(token) });
  }

  // Inserta (o encuentra) un identificador y devuelve el número de su fila (el "apuntador" del token).
  insertarIdentificador(token) {
    return this.consultar(token).numero;
  }

  // El sintáctico descubrió que un "ID" era en realidad una reservada mal escrita (compsa ~ compas):
  // su fila se quita si ningún otro token apunta a ella, y las filas siguientes se renumeran.
  descartarIdentificador(numero, tokens, token) {
    if (tokens.some((t) => t !== token && t.simbolo === numero)) return;
    this.simbolos.splice(numero - 1, 1);
    for (const s of this.simbolos) if (s.numero > numero) s.numero--;
    for (const t of tokens) if (t.simbolo > numero) t.simbolo--;
    for (const u of this.usos) if (u.simbolo > numero) u.simbolo--;
    delete token.simbolo;
  }

  // ---------- Fase sintáctica ----------
  // La fila a la que apunta un token ID (si el token no trae apuntador, se inserta como lo haría el léxico).
  fila(token) {
    return this.simbolos[(token.simbolo ?? this.insertarIdentificador(token)) - 1];
  }

  // Declaración de un patrón o una pista: completa la fila del ID. Si ya estaba declarada, es una redeclaración.
  declarar(token, tipo) {
    const s = this.fila(token);
    if (s.tipo !== null) {
      s.redeclaraciones.push({ tipo, ...pos(token) });
      return;                                        // se conserva la primera declaración
    }
    Object.assign(s, { tipo, ...pos(token) });
  }

  // `tocar ID`: el uso apunta a la fila del ID.
  usar(token, transposicion, repeticiones) {
    this.usos.push({ nombre: token.lexema, simbolo: this.fila(token).numero, ...pos(token),
                     transposicion: transposicion ?? 0, repeticiones });
  }

  // Al terminar el sintáctico: los usos cuya fila nunca se declaró.
  terminar() {
    this.sinDefinir = this.usos.filter((u) => this.simbolos[u.simbolo - 1].tipo === null);
  }

  #nueva(datos) {
    const s = { numero: this.simbolos.length + 1, redeclaraciones: [], ...datos };
    Object.defineProperty(s, 'token', { value: datos.token, enumerable: false });   // uso interno del léxico
    this.simbolos.push(s);
    return s;
  }
}

// buscar(tabla, nombre): la palabra reservada o el nombre declarado con ese nombre, o null.
export function buscarSimbolo(t, nombre) {
  return t.simbolos.find((s) => s.nombre === nombre && esNombre(s.token) && s.tipo !== null) ?? null;
}

// ---------- Tabla de símbolos que se muestra (pestaña Símbolos y `node simbolos.mjs`) ----------
// Una fila por cada lexema que reconoció el léxico (todo lo que cumple con un patrón), en el orden
// en que aparece: es la secuencia que recorre el sintáctico. Los errores léxicos y el fin de
// entrada (TK_FNA, que no tiene lexema) no entran.
export function filasSimbolos(tokens) {
  return tokens.filter((t) => t.tipo !== T.AUX_ERROR && t.tipo !== T.TK_FNA).map((t, i) => ({
    numero: i + 1, token: t.tipo, lexema: t.lexema,
    valor: t.valor ?? null, renglon: t.linea, columna: t.columna, inicio: t.inicio, fin: t.fin,
  }));
}
