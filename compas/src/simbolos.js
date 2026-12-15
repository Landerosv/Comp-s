// Tabla de símbolos de Compás.
//
// Guarda cada LEXEMA distinto del programa (una fila por lexema, con su primera aparición):
//
//   # | Nombre | Tipo | Renglón | Columna
//
// Quién la llena:
//
//   1. LÉXICO. Crea la tabla vacía. Con cada lexema que reconoce (todo lo que cumple un patrón)
//      consulta la tabla: si ya está, lo reutiliza; si no, lo inserta con la posición de su primera
//      aparición. Los espacios, los comentarios y los errores léxicos no entran.
//      - Forma de identificador: si es una palabra reservada entra como tal y se devuelve su token;
//        si no, es un identificador (tipo vacío hasta que el sintáctico encuentre su declaración). El
//        token ID lleva en `simbolo` el número de su fila, es decir, apunta a la tabla: <ID, 3>.
//      - Literales, operadores y delimitadores: entran con su categoría como tipo
//        (literal nota, operador, delimitador, ...).
//   2. SINTÁCTICO. Recibe la tabla y la completa conforme reconoce cada construcción:
//      - `patron melodia { ... }`  -> la fila de melodia: tipo patrón, posición de la declaración.
//      - `pista piano "Intro" { }` -> la fila de piano: tipo pista.
//      - `tocar melodia;` -> anota un uso de la fila de melodia.
//   3. SEMÁNTICO (etapa siguiente). Consulta la tabla: nombres sin declarar, redeclarados, etc.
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
