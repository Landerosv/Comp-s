// Analizador sintáctico de Compás: descenso recursivo, una función por no terminal.
// La GRAMÁTICA está en gramatica.js; aquí las decisiones se toman con la tabla M calculada
// de esa gramática (elegir), y se arman nodos { tipo, atributos, hijos, posición } para el semántico.
import { GRAMATICA } from './gramatica.js';
import { analizarGramatica } from './ll1.js';
import { T, RESERVADAS } from './tokens.js';
import { TablaSimbolos, AMBITO_GLOBAL } from './simbolos.js';
import { construirDerivacion } from './derivacion.js';

const G = analizarGramatica(GRAMATICA, { terminalesValidos: new Set(Object.values(T)) });
if (!G.esLL1) throw new Error('La gramática de Compás dejó de ser LL(1): ejecuta node gramatica.mjs');

// ---------- Puntos de sincronización (derivados de la gramática, no escritos a mano) ----------
// Tokens que SOLO pueden iniciar una declaración de nivel superior (compas, patron, pista).
// Si aparecen dentro de un bloque, casi seguro faltó un '}' antes de ellos.
const INICIO_DECL = G.FIRST.get('Declaracion');
const INICIO_INSTR = new Set([...G.FIRST.get('InstrPatron'), ...G.FIRST.get('InstrPista')]);
export const SOLO_TOPE = new Set([...INICIO_DECL].filter((t) => !INICIO_INSTR.has(t)));

// ---------- Límite de anidamiento ----------
// El parser es recursivo: sin tope, miles de 'repetir' anidados agotarían la pila de JavaScript y
// lanzarían una excepción en vez de un error del usuario. 200 niveles sobran para cualquier pieza real.
export const MAX_ANIDAMIENTO = 200;

// ---------- Mensajes: cómo se nombra cada token al usuario ----------
const NOMBRE = {
  ID: 'un identificador', LIT_NOTA: 'una nota (por ejemplo C4)', LIT_FRACCION: 'una fracción (por ejemplo 1/4)',
  LIT_TEMPO: 'un tempo (por ejemplo 120bpm)', LIT_ENTERO: 'un entero positivo', LIT_CADENA: 'una cadena entre comillas',
  TK_FNA: 'el fin del archivo',
  OP_FLECHA: "'->'", OP_MAS: "'+'", OP_MENOS: "'-'", OP_ASIGNA: "'='", OP_MENOR: "'<'", OP_MAYOR: "'>'",
  DEL_LLAVE_ABRE: "'{'", DEL_LLAVE_CIERRA: "'}'", DEL_PAREN_ABRE: "'('", DEL_PAREN_CIERRA: "')'",
  DEL_COMA: "','", DEL_PUNTO_COMA: "';'",
};
for (const [lexema, tipo] of RESERVADAS) NOMBRE[tipo] = `'${lexema}'`;   // PR_TEMPO -> 'tempo'

const unir = (xs) => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} o ${xs.at(-1)}`);
const encontrado = (t) => (t.tipo === T.TK_FNA ? NOMBRE.TK_FNA : `'${t.lexema}'`);

class ErrorSintactico extends Error {
  constructor(detalle) { super(detalle.mensaje); this.detalle = detalle; }
}

// ---------- Analizador ----------
class AnalizadorSintactico {
  constructor(tokens, tablaSimbolos) {
    // Los AUX_ERROR ya los reportó el lexer: el parser no los ve (evita errores en cascada).
    this.tokens = tokens.filter((t) => t.tipo !== T.AUX_ERROR);
    // La tabla de símbolos la crea el léxico; el sintáctico la completa al reconocer cada construcción.
    this.tabla = tablaSimbolos ?? new TablaSimbolos();
    this.ambito = AMBITO_GLOBAL;        // ámbito actual: 'global' o 'pista <nombre>'
    this.repeticiones = 1;              // cuántas veces se ejecuta lo que está dentro de los 'repetir' abiertos
    this.i = 0;
    this.ultimo = null;                 // último token consumido (para el fin de cada nodo)
    this.errores = [];
    this.detalles = [];
    this.malEscritas = [];              // reservadas mal escritas: se reportan también como error léxico
    // Árbol de derivación: cada producción elegida y cada token consumido, en orden (derivación por
    // la izquierda). `corte` = cuántos eventos valen: hasta el primer error que obligó a recuperarse.
    this.eventos = [];
    this.corte = null;
    this.todosLosTokens = tokens;
    this.usadas = new Set();            // producciones aplicadas (sirve para probar cobertura)
    this.anidado = 0;                   // cuántos 'repetir' hay abiertos ahora mismo
  }

  // --- utilidades de lectura ---
  actual() { return this.tokens[this.i]; }
  avanzar() {
    const t = this.tokens[this.i];
    this.ultimo = t;
    this.eventos.push({ token: t });
    if (this.i < this.tokens.length - 1) this.i++;   // TK_FNA nunca se "pasa"
    return t;
  }
  fallar(esperados) {
    if (this.corte === null) this.corte = this.eventos.length;
    const t = this.actual();
    const mensaje = `Error sintáctico (línea ${t.linea}, columna ${t.columna}): ` +
      `se esperaba ${unir(esperados.map((e) => NOMBRE[e]))} pero se encontró ${encontrado(t)}`;
    throw new ErrorSintactico({ mensaje, linea: t.linea, columna: t.columna, inicio: t.inicio, fin: t.fin,
                                esperados, encontrado: t.tipo });
  }
  fallarAnidamiento() {
    const t = this.actual();
    const mensaje = `Error sintáctico (línea ${t.linea}, columna ${t.columna}): ` +
      `bloques 'repetir' anidados más de ${MAX_ANIDAMIENTO} niveles`;
    throw new ErrorSintactico({ mensaje, linea: t.linea, columna: t.columna, inicio: t.inicio, fin: t.fin,
                                esperados: [], encontrado: t.tipo });
  }
  consumir(tipo) {                      // exige un terminal concreto
    if (this.actual().tipo !== tipo && !this.corregirReservada([tipo])) this.fallar([tipo]);
    return this.avanzar();
  }
  // Decide qué alternativa de la regla A aplicar mirando el token actual: M[A, a].
  // Devuelve la alternativa (lista de símbolos; [] = ε). Si la celda está vacía, es error sintáctico.
  elegir(A) {
    const fila = G.tabla.get(A);
    let ns = fila.get(this.actual().tipo);
    if (!ns && this.corregirReservada([...fila.keys()])) ns = fila.get(this.actual().tipo);
    if (!ns) this.fallar([...fila.keys()]);
    this.usadas.add(ns[0]);
    this.eventos.push({ produccion: G.producciones[ns[0] - 1] });
    return G.producciones[ns[0] - 1].der;
  }
  // Reservada mal escrita: el token actual es un ID que no cabe aquí, pero se parece a una reservada
  // que sí cabe (compsa ~ compas, y se esperaba compas). Se reportan dos errores (léxico y sintáctico)
  // y el análisis sigue como si dijera la reservada correcta: así no hay errores en cascada.
  corregirReservada(esperados) {
    const t = this.actual();
    if (t.tipo !== T.ID || !t.parecida || !esperados.includes(t.parecida.tipo)) return false;
    const { palabra, tipo } = t.parecida;
    const donde = `(línea ${t.linea}, columna ${t.columna})`;
    const lexico = `Error léxico ${donde}: '${t.lexema}' no es una palabra reservada; ¿quisiste decir '${palabra}'?`;
    this.malEscritas.push({ mensaje: lexico, linea: t.linea, columna: t.columna, inicio: t.inicio, fin: t.fin,
                            lexema: t.lexema, sugerencia: palabra });
    this.registrar({ mensaje: `Error sintáctico ${donde}: se esperaba ${unir(esperados.map((e) => NOMBRE[e]))} ` +
                       `pero se encontró '${t.lexema}'. ¿Quisiste decir '${palabra}'? (se siguió analizando como '${palabra}')`,
                     linea: t.linea, columna: t.columna, inicio: t.inicio, fin: t.fin,
                     esperados, encontrado: t.tipo, sugerencia: palabra });
    // No era un identificador: su fila en la tabla de símbolos sobra (si ningún otro token la usa).
    if (t.simbolo) this.tabla.descartarIdentificador(t.simbolo, this.todosLosTokens, t);
    t.sugerencia = palabra;                                  // para mostrarlo en la tabla de tokens
    this.tokens[this.i] = { ...t, tipo, simbolo: undefined }; // el parser sigue con la reservada correcta
    return true;
  }

  crear(tipo, ini, atributos = {}, hijos = []) {
    return { tipo, atributos, hijos, linea: ini.linea, columna: ini.columna, inicio: ini.inicio, fin: this.ultimo.fin };
  }
  registrar(detalle) {
    // Cualquier error que no sea una reservada corregida corta el árbol de derivación (ver derivacion.js).
    if (!detalle.sugerencia && this.corte === null) this.corte = this.eventos.length;
    const previo = this.detalles.at(-1);
    if (previo && previo.inicio === detalle.inicio) return previo;   // eco: se reutiliza el ya reportado
    this.errores.push(detalle.mensaje);
    this.detalles.push(detalle);
    return detalle;
  }

  // ---------- Recuperación en modo pánico ----------
  // Se llama desde el bucle de una lista cuando una sentencia falló: registra el error, descarta
  // tokens hasta un punto de sincronización y devuelve un nodo Error que ocupa el lugar de lo descartado.
  recuperar(e, ini, enBloque) {
    if (!(e instanceof ErrorSintactico)) throw e;      // un bug del parser no se disfraza de error del usuario
    const detalle = this.registrar(e.detalle);          // devuelve el detalle que quedó reportado
    if (enBloque) this.sincronizarSentencia(); else this.sincronizarDeclaracion();
    return { tipo: 'Error', atributos: { mensaje: detalle.mensaje }, hijos: [],
             linea: ini.linea, columna: ini.columna, inicio: ini.inicio,
             fin: Math.max(ini.fin, this.ultimo?.fin ?? 0) };
  }

  // Dentro de un patrón/pista/repetir: termina la sentencia rota en su ';' (se consume), o se detiene
  // antes del '}' que cierra el bloque actual. Las llaves anidadas se saltan completas.
  sincronizarSentencia() {
    let prof = 0;
    for (;;) {
      const t = this.actual().tipo;
      if (t === T.TK_FNA) return;
      if (prof === 0 && SOLO_TOPE.has(t)) return;                       // falta un '}': no consumir
      if (t === T.DEL_LLAVE_ABRE) prof++;
      else if (t === T.DEL_LLAVE_CIERRA) {
        if (prof === 0) return;                                         // cierra el bloque que nos contiene
        prof--;
        if (prof === 0) { this.avanzar(); return; }                     // terminó un bloque anidado
      } else if (t === T.DEL_PUNTO_COMA && prof === 0) { this.avanzar(); return; }
      this.avanzar();
    }
  }

  // En el nivel superior: termina en un ';' o en un bloque completo '{ ... }', o se detiene ante la
  // siguiente declaración (tempo, compas, patron o pista).
  sincronizarDeclaracion() {
    let prof = 0;
    for (;;) {
      const t = this.actual().tipo;
      if (t === T.TK_FNA) return;
      if (prof === 0 && INICIO_DECL.has(t)) return;
      if (t === T.DEL_LLAVE_ABRE) prof++;
      else if (t === T.DEL_LLAVE_CIERRA) {
        if (prof > 0) prof--;
        if (prof === 0) { this.avanzar(); return; }                     // cierre de bloque (o '}' suelta)
      } else if (t === T.DEL_PUNTO_COMA && prof === 0) { this.avanzar(); return; }
      this.avanzar();
    }
  }

  // Bucle común de las tres listas. `regla` es el no terminal de la lista y `uno()` analiza un elemento
  // devolviendo un arreglo de nodos. Si el elemento falla, se recupera y el bucle continúa.
  lista(regla, uno, enBloque) {
    const nodos = [];
    for (;;) {
      const ini = this.actual();
      const antes = this.i;
      try {
        if (this.elegir(regla).length === 0) break;                      // ε: terminó la lista
        nodos.push(...uno());
      } catch (e) {
        nodos.push(this.recuperar(e, ini, enBloque));
        const t = this.actual().tipo;
        if (t === T.TK_FNA) break;                                       // no hay nada más que leer
        if (enBloque && SOLO_TOPE.has(t)) break;                         // el bloque quedó sin cerrar
      }
      if (this.i === antes) {                                            // seguro contra bucles infinitos
        if (this.actual().tipo === T.TK_FNA || this.actual().tipo === T.DEL_LLAVE_CIERRA) break;
        this.avanzar();
      }
    }
    return nodos;
  }

  analizar() {
    let arbol = null;
    try { arbol = this.programa(); }
    catch (e) { if (!(e instanceof ErrorSintactico)) throw e; this.registrar(e.detalle); }
    this.tabla.terminar();
    return { arbol, completo: this.errores.length === 0, errores: this.errores, detalles: this.detalles,
             reservadasMalEscritas: this.malEscritas,
             tablaSimbolos: this.tabla,
             derivacion: construirDerivacion(this.eventos, this.corte, G),
             produccionesUsadas: [...this.usadas].sort((a, b) => a - b) };
  }

  // ---------- Una función por no terminal ----------
  // Programa → Declaraciones
  programa() {
    const ini = this.actual();
    this.usadas.add(1);
    this.eventos.push({ produccion: G.producciones[0] });          // Programa → Declaraciones
    const hijos = this.declaraciones();
    this.consumir(GRAMATICA.fin);
    return this.crear('Programa', ini, {}, hijos);
  }

  // Declaraciones → Declaracion Declaraciones | ε   (la recursión a la derecha se escribe como bucle)
  declaraciones() { return this.lista('Declaraciones', () => [this.declaracion()], false); }

  declaracion() {
    const alt = this.elegir('Declaracion');
    const ini = this.actual();
    switch (alt[0]) {
      case T.PR_TEMPO: {
        this.consumir(T.PR_TEMPO); this.consumir(T.OP_ASIGNA);
        const v = this.consumir(T.LIT_TEMPO); this.consumir(T.DEL_PUNTO_COMA);
        this.tabla.asignar('tempo', ini, AMBITO_GLOBAL, `${v.valor}`, { bpm: v.valor });
        return this.crear('DeclTempo', ini, { bpm: v.valor });
      }
      case T.PR_COMPAS: {
        this.consumir(T.PR_COMPAS); this.consumir(T.OP_ASIGNA);
        const f = this.consumir(T.LIT_FRACCION); this.consumir(T.DEL_PUNTO_COMA);
        this.tabla.asignar('compas', ini, AMBITO_GLOBAL, `${f.valor.numerador}/${f.valor.denominador}`, { ...f.valor });
        return this.crear('DeclCompas', ini, { numerador: f.valor.numerador, denominador: f.valor.denominador });
      }
      case T.PR_PATRON: {
        this.consumir(T.PR_PATRON);
        const id = this.consumir(T.ID);
        const simbolo = this.tabla.declarar(id, 'patrón', '—', null);     // completa la fila a la que apunta el ID
        this.consumir(T.DEL_LLAVE_ABRE);
        const hijos = this.listaPatron();
        this.tabla.completarPatron(simbolo, hijos);                        // valor: duración total
        this.consumir(T.DEL_LLAVE_CIERRA);
        return this.crear('Patron', ini, { nombre: id.lexema, posNombre: ubicacion(id) }, hijos);
      }
      case T.PR_PISTA: {
        this.consumir(T.PR_PISTA);
        const id = this.consumir(T.ID);
        const titulo = this.nombrePista();
        this.tabla.declarar(id, 'pista', titulo === null ? '—' : `"${titulo}"`, { titulo });
        this.consumir(T.DEL_LLAVE_ABRE);
        let hijos;
        this.ambito = `pista ${id.lexema}`;                                // la pista abre su propio ámbito
        try { hijos = this.listaPista(); } finally { this.ambito = AMBITO_GLOBAL; }
        this.consumir(T.DEL_LLAVE_CIERRA);
        return this.crear('Pista', ini, { nombre: id.lexema, titulo, posNombre: ubicacion(id) }, hijos);
      }
      default: throw new Error(`declaracion: alternativa sin manejar (${alt[0]})`);
    }
  }

  // NombrePista → LIT_CADENA | ε
  nombrePista() {
    return this.elegir('NombrePista').length ? this.consumir(T.LIT_CADENA).valor : null;
  }

  // ----- patrones -----
  // ListaPatron → InstrPatron ListaPatron | ε   (cada InstrPatron aporta uno o más nodos)
  listaPatron() { return this.lista('ListaPatron', () => this.instrPatron(), true); }

  instrPatron() {
    const alt = this.elegir('InstrPatron');
    const ini = this.actual();
    if (alt[0] === 'Evento') {                       // Evento MasEventos ;
      const eventos = [this.evento()];
      while (this.elegir('MasEventos').length > 0) {  // MasEventos → , Evento MasEventos | ε
        this.consumir(T.DEL_COMA);
        eventos.push(this.evento());
      }
      this.consumir(T.DEL_PUNTO_COMA);
      return eventos;
    }
    if (alt[0] === 'Dinamica') {                     // Dinamica Cambio Dinamica ;
      const desde = this.dinamica();
      const tipo = this.cambio();
      const hasta = this.dinamica();
      this.consumir(T.DEL_PUNTO_COMA);
      return [this.crear('CambioDinamica', ini, { desde, hasta, tipo })];
    }
    throw new Error(`instrPatron: alternativa sin manejar (${alt[0]})`);
  }

  evento() {
    const alt = this.elegir('Evento');
    const ini = this.actual();
    if (alt[0] === T.LIT_NOTA) {
      const n = this.consumir(T.LIT_NOTA);
      const f = this.consumir(T.LIT_FRACCION);
      const dinamica = this.dinamicaOpc();
      const c1 = n.lexema[1];                        // 'C#5' -> '#'; 'C5' -> '5'
      return this.crear('Nota', ini, {
        nota: n.lexema, letra: n.lexema[0], alteracion: c1 === '#' || c1 === 'b' ? c1 : null,
        octava: Number(n.lexema.at(-1)), duracion: f.valor, dinamica });
    }
    if (alt[0] === T.PR_SILENCIO) {
      this.consumir(T.PR_SILENCIO);
      const f = this.consumir(T.LIT_FRACCION);
      return this.crear('Silencio', ini, { duracion: f.valor });
    }
    throw new Error(`evento: alternativa sin manejar (${alt[0]})`);
  }

  dinamicaOpc() { return this.elegir('DinamicaOpc').length ? this.dinamica() : null; }

  dinamica() {                                       // Dinamica → forte | medio | suave
    const alt = this.elegir('Dinamica');
    return this.consumir(alt[0]).lexema;
  }

  cambio() {                                         // Cambio → < | >
    const alt = this.elegir('Cambio');
    return this.consumir(alt[0]).tipo === T.OP_MENOR ? 'crescendo' : 'decrescendo';
  }

  // ----- pistas -----
  listaPista() { return this.lista('ListaPista', () => [this.instrPista()], true); }

  instrPista() {
    const alt = this.elegir('InstrPista');
    const ini = this.actual();
    switch (alt[0]) {
      case T.PR_TOCAR: {
        this.consumir(T.PR_TOCAR);
        const id = this.consumir(T.ID);
        const transposicion = this.transposicion();
        this.consumir(T.DEL_PUNTO_COMA);
        this.tabla.usar(id, this.ambito, transposicion, this.repeticiones);
        return this.crear('Tocar', ini, { patron: id.lexema, posPatron: ubicacion(id), transposicion });
      }
      case T.PR_REPETIR: {
        if (this.anidado >= MAX_ANIDAMIENTO) this.fallarAnidamiento();   // antes de consumir: la recuperación salta todo el bloque
        this.consumir(T.PR_REPETIR);
        const veces = this.consumir(T.LIT_ENTERO).valor;
        this.consumir(T.DEL_LLAVE_ABRE);
        let hijos;
        this.anidado++;
        const fuera = this.repeticiones;
        this.repeticiones *= veces;
        try { hijos = this.listaPista(); } finally { this.anidado--; this.repeticiones = fuera; }
        this.consumir(T.DEL_LLAVE_CIERRA);
        return this.crear('Repetir', ini, { veces }, hijos);
      }
      case T.PR_TEMPO: {
        this.consumir(T.PR_TEMPO); this.consumir(T.OP_ASIGNA);
        const desde = this.consumir(T.LIT_TEMPO).valor;
        const hasta = this.cambioTempo();
        this.consumir(T.DEL_PUNTO_COMA);
        this.tabla.asignar('tempo', ini, this.ambito, hasta === null ? `${desde}` : `${desde} → ${hasta}`, { bpm: desde, hasta });
        return this.crear('CambioTempo', ini, { desde, hasta });
      }
      default: throw new Error(`instrPista: alternativa sin manejar (${alt[0]})`);
    }
  }

  // Transposicion → Signo LIT_ENTERO | ε      (semitonos con signo, o null si no hay)
  transposicion() {
    if (this.elegir('Transposicion').length === 0) return null;
    const signo = this.consumir(this.elegir('Signo')[0]).tipo === T.OP_MAS ? 1 : -1;
    return signo * this.consumir(T.LIT_ENTERO).valor;
  }

  // CambioTempo → -> LIT_TEMPO | ε            (tempo final, o null si no hay flecha)
  cambioTempo() {
    if (this.elegir('CambioTempo').length === 0) return null;
    this.consumir(T.OP_FLECHA);
    return this.consumir(T.LIT_TEMPO).valor;
  }
}

const ubicacion = (t) => ({ linea: t.linea, columna: t.columna, inicio: t.inicio, fin: t.fin });

// tablaSimbolos: la que creó el léxico (tokenizar). Si no se pasa, el parser usa una nueva.
export function analizarSintactico(tokens, tablaSimbolos) {
  return new AnalizadorSintactico(tokens, tablaSimbolos).analizar();
}
