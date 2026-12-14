// Tabla de símbolos de Compás.
//
// Guarda cada NOMBRE del programa:
//
//   # | Nombre | Tipo | Renglón | Columna
//
// Quién la llena:
//
//   1. LÉXICO. Crea la tabla. Cada vez que reconoce un ID, lo busca: si no está lo inserta (solo con
//      su nombre y la posición de su primera aparición) y si ya está reutiliza su fila. El token ID
//      lleva en `simbolo` el número de esa fila, es decir, apunta a la tabla: <ID, 3>.
//   2. SINTÁCTICO. Recibe la tabla y la completa conforme reconoce cada construcción:
//      - `patron melodia { ... }`  -> la fila de melodia: tipo patrón, posición de la declaración.
//      - `pista piano "Intro" { }` -> la fila de piano: tipo pista.
//      - `tempo = 120bpm;` y `compas = 4/4;` -> inserta tempo y compas la primera vez que aparecen
//        (son palabras reservadas, no ID, así que el léxico no las inserta).
//      - `tocar melodia;` -> anota un uso de la fila de melodia.
//   3. SEMÁNTICO (etapa siguiente). Consulta la tabla: nombres sin declarar, redeclarados, etc.

const pos = (t) => ({ renglon: t.linea, columna: t.columna, inicio: t.inicio, fin: t.fin });

export class TablaSimbolos {
  constructor() {
    this.simbolos = [];     // las filas, en orden de inserción (numero = índice + 1)
    this.usos = [];         // cada `tocar`, para el semántico
    this.sinDefinir = [];   // usos de nombres que nadie declaró (se calcula al terminar el sintáctico)
  }

  // ---------- Fase léxica ----------
  // Inserta el ID si no está y devuelve el número de su fila (el "apuntador" que lleva el token).
  insertarIdentificador(token) {
    // (un ID nunca se llama tempo ni compas: son reservadas; por eso basta buscar por nombre)
    const previo = this.simbolos.find((s) => s.nombre === token.lexema);
    if (previo) return previo.numero;
    return this.#nueva({ nombre: token.lexema, tipo: null, ...pos(token) }).numero;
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

  // tempo y compas: la primera vez que aparecen se inserta su fila; las siguientes no cambian nada.
  registrarPredefinida(nombre, tokenPalabra) {
    if (this.simbolos.some((x) => x.nombre === nombre)) return;
    this.#nueva({ nombre, tipo: nombre === 'tempo' ? 'tempo (bpm)' : 'compás', ...pos(tokenPalabra) });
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
    this.simbolos.push(s);
    return s;
  }
}

// buscar(tabla, nombre): el símbolo declarado con ese nombre, o null.
export function buscarSimbolo(t, nombre) {
  return t.simbolos.find((s) => s.nombre === nombre && s.tipo !== null) ?? null;
}