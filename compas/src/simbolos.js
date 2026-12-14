// Tabla de símbolos de Compás.
//
// Guarda cada NOMBRE del programa con sus atributos:
//
//   # | Nombre | Tipo | Valor | Ámbito | Renglón | Columna
//
// Quién la llena:
//
//   1. LÉXICO. Crea la tabla. Cada vez que reconoce un ID, lo busca: si no está lo inserta (solo con
//      su nombre y la posición de su primera aparición) y si ya está reutiliza su fila. El token ID
//      lleva en `simbolo` el número de esa fila, es decir, apunta a la tabla: <ID, 3>.
//   2. SINTÁCTICO. Recibe la tabla y la completa conforme reconoce cada construcción:
//      - `patron melodia { ... }`  -> la fila de melodia: tipo patrón, valor = duración total.
//      - `pista piano "Intro" { }` -> la fila de piano: tipo pista, valor = título.
//      - `tempo = 120bpm;` y `compas = 4/4;` -> inserta las variables predefinidas tempo y compas
//        (son palabras reservadas, no ID, así que el léxico no las inserta).
//      - `tempo = ...` dentro de una pista -> un tempo LOCAL de esa pista (otra fila, otro ámbito).
//      - `tocar melodia;` -> anota un uso de la fila de melodia.
//   3. SEMÁNTICO (etapa siguiente). Consulta la tabla: nombres sin declarar, redeclarados, etc.
//
// Ámbitos: el global y uno por cada pista. `buscar` revisa primero el ámbito indicado y luego el global.

export const AMBITO_GLOBAL = 'global';

const mcd = (a, b) => (b === 0 ? a : mcd(b, a % b));
function sumar(a, b) {
  const n = a.numerador * b.denominador + b.numerador * a.denominador;
  const d = a.denominador * b.denominador;
  const m = mcd(n, d);
  return { numerador: n / m, denominador: d / m };
}
const fraccionATexto = (f) => (f.denominador === 1 ? String(f.numerador) : `${f.numerador}/${f.denominador}`);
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
    return this.#nueva({ nombre: token.lexema, tipo: null, valor: null, ambito: null, ...pos(token) }).numero;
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
  declarar(token, tipo, valor, atributos) {
    const s = this.fila(token);
    if (s.tipo !== null) {
      s.redeclaraciones.push({ tipo, ...pos(token) });
      return null;                                   // el sintáctico no debe tocar la primera declaración
    }
    Object.assign(s, { tipo, valor, ambito: AMBITO_GLOBAL, atributos, ...pos(token) });
    return s;
  }

  // Patrón ya completo: su valor es la duración total de sus notas y silencios.
  completarPatron(s, nodos) {
    if (!s) return;
    const eventos = nodos.filter((n) => n.tipo === 'Nota' || n.tipo === 'Silencio');
    const duracion = eventos.reduce((total, n) => sumar(total, n.atributos.duracion), { numerador: 0, denominador: 1 });
    s.valor = `duración ${fraccionATexto(duracion)}`;
    s.atributos = { eventos: eventos.length, duracion };
  }

  // tempo y compas: la primera asignación en un ámbito inserta la fila; las siguientes actualizan su valor.
  asignar(nombre, tokenPalabra, ambito, valor, atributos) {
    const s = this.simbolos.find((x) => x.nombre === nombre && x.ambito === ambito);
    if (s) { s.valor = valor; s.atributos = atributos; return; }
    this.#nueva({ nombre, tipo: nombre === 'tempo' ? 'tempo (bpm)' : 'compás', valor, ambito,
                  ...pos(tokenPalabra), atributos });
  }

  // `tocar ID`: el uso apunta a la fila del ID.
  usar(token, ambito, transposicion, repeticiones) {
    this.usos.push({ nombre: token.lexema, simbolo: this.fila(token).numero, ambito, ...pos(token),
                     transposicion: transposicion ?? 0, repeticiones });
  }

  // Al terminar el sintáctico: los usos cuya fila nunca se declaró.
  terminar() {
    this.sinDefinir = this.usos.filter((u) => this.simbolos[u.simbolo - 1].tipo === null);
  }

  #nueva(datos) {
    const s = { numero: this.simbolos.length + 1, redeclaraciones: [], atributos: null, ...datos };
    this.simbolos.push(s);
    return s;
  }
}

// buscar(tabla, nombre, ámbito): primero en el ámbito indicado y, si no está, en el global.
// Solo encuentra nombres declarados.
export function buscarSimbolo(t, nombre, ambito = AMBITO_GLOBAL) {
  const en = (amb) => t.simbolos.find((s) => s.nombre === nombre && s.ambito === amb);
  return en(ambito) ?? (ambito === AMBITO_GLOBAL ? null : en(AMBITO_GLOBAL)) ?? null;
}
