import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { analizar, analizarSintactico, tokenizar, TablaSimbolos, T } from '../src/index.js';
import { GRAMATICA } from '../src/gramatica.js';
import { RESERVADAS } from '../src/tokens.js';
import { MAX_ANIDAMIENTO } from '../src/parser.js';
import { arbolATexto } from '../src/index.js';

const pieza = readFileSync(new URL('../ejemplos/pieza.compas', import.meta.url), 'utf8');
const tipos = (nodos) => nodos.map((n) => n.tipo);

// ---------- Programa de ejemplo ----------
test('pieza.compas se analiza sin errores y tiene la estructura esperada', () => {
  const r = analizar(pieza);
  assert.deepEqual(r.erroresLexicos, []);
  assert.deepEqual(r.erroresSintacticos, []);
  assert.equal(r.arbol.tipo, 'Programa');
  assert.deepEqual(tipos(r.arbol.hijos), ['DeclTempo', 'DeclCompas', 'Patron', 'Patron', 'Pista']);
});
test('atributos: tempo, compás, patrones y pista', () => {
  const [tempo, compas, melodia, final, piano] = analizar(pieza).arbol.hijos;
  assert.equal(tempo.atributos.bpm, 120);
  assert.deepEqual([compas.atributos.numerador, compas.atributos.denominador], [4, 4]);
  assert.equal(melodia.atributos.nombre, 'melodia');
  assert.deepEqual(tipos(melodia.hijos), ['Nota', 'Nota', 'Nota', 'Silencio', 'Nota']);
  assert.deepEqual(melodia.hijos[4].atributos, { nota: 'C#5', letra: 'C', alteracion: '#', octava: 5,
    duracion: { numerador: 1, denominador: 2 }, dinamica: 'forte' });
  assert.deepEqual(final.hijos.at(-1).atributos, { desde: 'suave', hasta: 'forte', tipo: 'crescendo' });
  assert.equal(piano.atributos.nombre, 'piano');
  assert.equal(piano.atributos.titulo, 'Intro');
});
test('atributos dentro de la pista: repetir, tocar con transposición y cambio de tempo', () => {
  const piano = analizar(pieza).arbol.hijos[4];
  const [rep, t1, t2, tempo] = piano.hijos;
  assert.equal(rep.tipo, 'Repetir');
  assert.equal(rep.atributos.veces, 4);
  assert.deepEqual(tipos(rep.hijos), ['Tocar']);
  assert.equal(rep.hijos[0].atributos.transposicion, null);
  assert.deepEqual([t1.atributos.patron, t1.atributos.transposicion], ['melodia', 2]);
  assert.deepEqual([t2.atributos.patron, t2.atributos.transposicion], ['final', -3]);
  assert.deepEqual([tempo.atributos.desde, tempo.atributos.hasta], [120, 97.5]);
});
test('los nodos llevan línea, columna y rango de texto', () => {
  const r = analizar(pieza);
  const melodia = r.arbol.hijos[2];
  assert.deepEqual([melodia.linea, melodia.columna], [5, 1]);
  assert.equal(pieza.slice(melodia.inicio, melodia.fin).startsWith('patron melodia {'), true);
  assert.equal(pieza.slice(melodia.inicio, melodia.fin).endsWith('}'), true);
  const posM = pieza.indexOf('melodia');
  assert.deepEqual(melodia.atributos.posNombre, { linea: 5, columna: 8, inicio: posM, fin: posM + 7 });
});

// ---------- Casos válidos pequeños ----------
test('un archivo vacío (o solo comentarios) es un programa válido', () => {
  for (const texto of ['', '// nada\n', '   \n']) {
    const r = analizar(texto);
    assert.deepEqual(r.erroresSintacticos, []);
    assert.deepEqual(r.arbol.hijos, []);
  }
});
test('pista sin título, silencio dentro de una lista con comas y tempo sin flecha', () => {
  const r = analizar('pista p { tempo = 90bpm; }\npatron a { C4 1/4, silencio 1/4, E4 1/4 medio; }');
  assert.deepEqual(r.erroresSintacticos, []);
  const [pista, patron] = r.arbol.hijos;
  assert.equal(pista.atributos.titulo, null);
  assert.equal(pista.hijos[0].atributos.hasta, null);
  assert.deepEqual(tipos(patron.hijos), ['Nota', 'Silencio', 'Nota']);
  assert.equal(patron.hijos[2].atributos.dinamica, 'medio');
});
test('decrescendo y repetir anidado', () => {
  const r = analizar('patron a { forte > suave; }\npista p { repetir 2 { repetir 3 { tocar a - 1; } } }');
  assert.deepEqual(r.erroresSintacticos, []);
  assert.equal(r.arbol.hijos[0].hijos[0].atributos.tipo, 'decrescendo');
  assert.equal(r.arbol.hijos[1].hijos[0].hijos[0].tipo, 'Repetir');
});

// ---------- Mensajes de los errores sintácticos (se comprueba el primero de cada programa) ----------
const primero = (texto) => analizar(texto).erroresSintacticos[0];
test('falta el punto y coma', () => {
  assert.equal(primero('tempo = 120bpm'),
    "Error sintáctico (línea 1, columna 15): se esperaba ';' pero se encontró el fin del archivo");
});
test('falta el signo =', () => {
  assert.equal(primero('tempo 120bpm;'),
    "Error sintáctico (línea 1, columna 7): se esperaba '=' pero se encontró '120bpm'");
});
test('algo que no es una declaración en el nivel superior', () => {
  assert.equal(primero('foo'),
    "Error sintáctico (línea 1, columna 1): se esperaba 'tempo', 'compas', 'patron', 'pista' o el fin del archivo pero se encontró 'foo'");
});
test('una instrucción de pista dentro de un patrón', () => {
  assert.match(primero('patron p { tocar x; }'), /línea 1, columna 12.*pero se encontró 'tocar'/);
});
test('falta cerrar la llave al final del archivo', () => {
  assert.match(primero('patron p { C4 1/4;'), /columna 19.*pero se encontró el fin del archivo/);
});
test('una nota sin duración', () => {
  assert.match(primero('patron p { C4 ; }'), /se esperaba una fracción \(por ejemplo 1\/4\) pero se encontró ';'/);
});
test('un error en el nivel superior se reporta una sola vez y queda un nodo Error en el árbol', () => {
  const r = analizar('foo bar baz');
  assert.equal(r.erroresSintacticos.length, 1);
  assert.deepEqual(tipos(r.arbol.hijos), ['Error']);
  assert.equal(r.completo, false);
});
test('el detalle del error trae posición y esperados para la interfaz', () => {
  const d = analizar('tempo = 120bpm').detallesSintacticos[0];
  assert.deepEqual([d.linea, d.columna, d.esperados, d.encontrado], [1, 15, [T.DEL_PUNTO_COMA], T.TK_FNA]);
});

// ---------- Errores léxicos y sintácticos conviven ----------
test('el parser no ve los AUX_ERROR: un carácter ajeno no produce error sintáctico', () => {
  const r = analizar('tempo = @ 120bpm;');
  assert.equal(r.erroresLexicos.length, 1);
  assert.deepEqual(r.erroresSintacticos, []);
  assert.equal(r.arbol.hijos[0].atributos.bpm, 120);
});

// ---------- El parser acepta TODO lo que la gramática genera ----------
function generarOracion(rng, maxProfundidad) {
  const salida = [];
  const expandir = (A, prof) => {
    const alts = GRAMATICA.reglas[A];
    const alt = prof > maxProfundidad
      ? alts.reduce((a, b) => (b.length < a.length ? b : a))     // al pasarse de profundidad, la más corta
      : alts[Math.floor(rng() * alts.length)];
    for (const s of alt) {
      if (Object.hasOwn(GRAMATICA.reglas, s)) expandir(s, prof + 1);
      else salida.push(s);
    }
  };
  expandir(GRAMATICA.inicio, 0);
  return salida;
}
const LEXEMA = Object.fromEntries([...RESERVADAS].map(([lex, tipo]) => [tipo, lex]));
const FALSO = { ID: 'x', LIT_NOTA: 'C4', LIT_FRACCION: '1/4', LIT_TEMPO: '120bpm', LIT_ENTERO: '2', LIT_CADENA: '"t"',
  OP_FLECHA: '->', OP_MAS: '+', OP_MENOS: '-', OP_ASIGNA: '=', OP_MENOR: '<', OP_MAYOR: '>',
  DEL_LLAVE_ABRE: '{', DEL_LLAVE_CIERRA: '}', DEL_COMA: ',', DEL_PUNTO_COMA: ';' };
const VALOR = { LIT_TEMPO: 120, LIT_ENTERO: 2, LIT_FRACCION: { numerador: 1, denominador: 4 }, LIT_CADENA: 't' };
// Arma a mano la tabla de símbolos que recibiría el sintáctico (como si la hubiera creado el léxico).
function aTokens(tipos) {
  const tabla = new TablaSimbolos();
  tipos.forEach((tipo, i) => tabla.agregar({ tipo, lexema: LEXEMA[tipo] ?? FALSO[tipo], valor: VALOR[tipo] ?? null,
    linea: 1, columna: i + 1, inicio: i, fin: i + 1 }));
  tabla.cerrar({ tipo: T.TK_FNA, lexema: '', valor: null, linea: 1, columna: tipos.length + 1, inicio: tipos.length, fin: tipos.length });
  return tabla;
}
test('conformidad: 500 oraciones generadas desde la gramática se aceptan sin errores', () => {
  let semilla = 12345;
  const rng = () => ((semilla = (semilla * 1103515245 + 12345) % 2147483648) / 2147483648);
  for (let k = 0; k < 500; k++) {
    const oracion = generarOracion(rng, 3 + (k % 6));
    const r = analizarSintactico(aTokens(oracion));
    assert.deepEqual(r.errores, [], `se rechazó: ${oracion.join(' ')}`);
  }
});
test('cobertura: un programa completo ejercita las 35 producciones', () => {
  const programa = `
    tempo = 100bpm; compas = 3/4;
    patron a { C4 1/4, silencio 1/4, E4 1/2 forte; silencio 1/2; suave < forte; forte > medio; }
    patron b { }
    pista p "Titulo" { tocar a; tocar a + 2; tocar a - 1; repetir 2 { tocar b; } tempo = 90bpm; tempo = 90bpm -> 80bpm; }
    pista q { }`;
  const r = analizar(programa);
  assert.deepEqual(r.erroresSintacticos, []);
  assert.deepEqual(r.produccionesUsadas, Array.from({ length: 35 }, (_, i) => i + 1));
});

// =====================================================================
// Paso 3: recuperación de errores en modo pánico
// =====================================================================
const lineas = (r) => r.detallesSintacticos.map((d) => d.linea);

test('recuperación: varios errores independientes se reportan en una sola pasada', () => {
  const r = analizar([
    'tempo = ;',                       // error 1: falta el tempo
    'compas = 4/4;',
    'patron a { C4 ; E4 1/4; }',       // error 2: nota sin duración
    'pista p { tocar ; }',             // error 3: falta el nombre del patrón
  ].join('\n'));
  assert.deepEqual(lineas(r), [1, 3, 4]);
  assert.equal(r.completo, false);
  const [t, c, patron, pista] = r.arbol.hijos;
  assert.deepEqual([t.tipo, c.tipo, patron.tipo, pista.tipo], ['Error', 'DeclCompas', 'Patron', 'Pista']);
  assert.deepEqual(tipos(patron.hijos), ['Error', 'Nota']);       // lo bueno después del error se conserva
  assert.deepEqual(tipos(pista.hijos), ['Error']);
});
test('recuperación: falta un ; entre dos notas, se salta solo esa sentencia', () => {
  const r = analizar('patron a { C4 1/4 E4 1/4; silencio 1/4; }');
  assert.equal(r.erroresSintacticos.length, 1);
  assert.match(r.erroresSintacticos[0], /columna 19.*pero se encontró 'E4'/);
  assert.deepEqual(tipos(r.arbol.hijos[0].hijos), ['Error', 'Silencio']);
});
test('recuperación: falta un } y empieza otra declaración (un solo error, la siguiente se analiza)', () => {
  const r = analizar('patron a { C4 1/4;\npatron b { E4 1/4; }');
  assert.equal(r.erroresSintacticos.length, 1);
  assert.equal(lineas(r)[0], 2);
  assert.deepEqual(tipos(r.arbol.hijos), ['Error', 'Patron']);
  assert.equal(r.arbol.hijos[1].atributos.nombre, 'b');
});
test('recuperación: una } suelta en el nivel superior se descarta y se sigue', () => {
  const r = analizar('tempo = 120bpm; } compas = 4/4;');
  assert.equal(r.erroresSintacticos.length, 1);
  assert.deepEqual(tipos(r.arbol.hijos), ['DeclTempo', 'Error', 'DeclCompas']);
});
test('recuperación: un error dentro de un repetir anidado no rompe la pista', () => {
  const r = analizar('pista p { repetir 2 { tocar ; tocar a; } tocar b; }');
  assert.equal(r.erroresSintacticos.length, 1);
  const pista = r.arbol.hijos[0];
  assert.deepEqual(tipos(pista.hijos), ['Repetir', 'Tocar']);
  assert.deepEqual(tipos(pista.hijos[0].hijos), ['Error', 'Tocar']);
});
test('recuperación: error en el encabezado salta el bloque completo', () => {
  const r = analizar('pista { tempo = 90bpm; } tempo = 100bpm;');
  assert.equal(r.erroresSintacticos.length, 1);
  assert.deepEqual(tipos(r.arbol.hijos), ['Error', 'DeclTempo']);
  assert.equal(r.arbol.hijos[1].atributos.bpm, 100);
});
test('recuperación: fin de archivo dentro de un bloque da un solo error', () => {
  const r = analizar('pista p { tocar a;');
  assert.equal(r.erroresSintacticos.length, 1);
  assert.match(r.erroresSintacticos[0], /pero se encontró el fin del archivo/);
});
test('el nodo Error guarda el mensaje y un rango de texto válido', () => {
  const texto = 'tempo = ;\ncompas = 4/4;';
  const err = analizar(texto).arbol.hijos[0];
  assert.equal(err.tipo, 'Error');
  assert.match(err.atributos.mensaje, /^Error sintáctico \(línea 1, columna 9\)/);
  assert.equal(texto.slice(err.inicio, err.fin), 'tempo = ;');
});
test('sin errores: el árbol es completo y no contiene nodos Error', () => {
  const r = analizar(pieza);
  assert.equal(r.completo, true);
  const hayError = (n) => n.tipo === 'Error' || n.hijos.some(hayError);
  assert.equal(hayError(r.arbol), false);
});
test('errores léxicos y sintácticos se reportan juntos', () => {
  const r = analizar('tempo = @ ;\ncompas = 4/4;');
  assert.equal(r.erroresLexicos.length, 1);
  assert.equal(r.erroresSintacticos.length, 1);
  assert.deepEqual(tipos(r.arbol.hijos), ['Error', 'DeclCompas']);
});

// ---------- Robustez: entradas rotas al azar siempre terminan y nunca lanzan excepciones internas ----------
test('fuzz: 1000 oraciones mutadas terminan, no lanzan y dan errores coherentes', () => {
  let semilla = 987654;
  const rng = () => ((semilla = (semilla * 1103515245 + 12345) % 2147483648) / 2147483648);
  const pool = Object.values(T).filter((t) => !t.startsWith('AUX_') && t !== T.TK_FNA);
  for (let k = 0; k < 1000; k++) {
    const tipos_ = generarOracion(rng, 2 + (k % 6));
    const pos = Math.floor(rng() * (tipos_.length + 1));
    const modo = k % 3;                                              // 0 borrar, 1 insertar al azar, 2 reemplazar
    if (modo === 0 && tipos_.length) tipos_.splice(pos, 1);
    else if (modo === 1) tipos_.splice(pos, 0, pool[Math.floor(rng() * pool.length)]);
    else if (tipos_.length) tipos_[Math.min(pos, tipos_.length - 1)] = pool[Math.floor(rng() * pool.length)];
    const toks = aTokens(tipos_);
    const r = analizarSintactico(toks);                              // si hubiera un bucle infinito, la prueba se colgaría
    assert.equal(r.errores.length, r.detalles.length);
    assert.equal(r.completo, r.errores.length === 0);
    assert.ok(r.errores.length <= toks.filas.length + 1, 'más errores que tokens');
    assert.equal(r.arbol.tipo, 'Programa');
  }
});
test('fuzz: secuencias de tokens totalmente al azar también terminan', () => {
  let semilla = 4242;
  const rng = () => ((semilla = (semilla * 1103515245 + 12345) % 2147483648) / 2147483648);
  const pool = Object.values(T).filter((t) => !t.startsWith('AUX_') && t !== T.TK_FNA);
  for (let k = 0; k < 1000; k++) {
    const n = Math.floor(rng() * 40);
    const toks = aTokens(Array.from({ length: n }, () => pool[Math.floor(rng() * pool.length)]));
    const r = analizarSintactico(toks);
    assert.equal(r.arbol.tipo, 'Programa');
    if (r.errores.length === 0) assert.equal(r.completo, true);
  }
});

test('el nodo Error usa el mismo mensaje que la lista de errores (aunque el error se detecte dos veces)', () => {
  const r = analizar('patron a { C4 1/4;\npatron b { E4 1/4; }');
  assert.equal(r.erroresSintacticos.length, 1);
  assert.equal(r.arbol.hijos[0].atributos.mensaje, r.erroresSintacticos[0]);
});
test('fuzz: cada nodo Error del árbol corresponde a un mensaje de la lista de errores', () => {
  let semilla = 555;
  const rng = () => ((semilla = (semilla * 1103515245 + 12345) % 2147483648) / 2147483648);
  const pool = Object.values(T).filter((t) => !t.startsWith('AUX_') && t !== T.TK_FNA);
  const nodosError = (n) => (n.tipo === 'Error' ? [n] : []).concat(...n.hijos.map(nodosError));
  for (let k = 0; k < 500; k++) {
    const o = generarOracion(rng, 2 + (k % 6));
    o.splice(Math.floor(rng() * (o.length + 1)), 0, pool[Math.floor(rng() * pool.length)]);
    const r = analizarSintactico(aTokens(o));
    for (const n of nodosError(r.arbol)) assert.ok(r.errores.includes(n.atributos.mensaje), n.atributos.mensaje);
  }
});

// =====================================================================
// Paso 4: robustez y límites
// =====================================================================
// pista p { repetir 2 { repetir 2 { ... { tocar a; } ... } } }   con n 'repetir' anidados
const anidar = (n) => 'pista p { ' + 'repetir 2 { '.repeat(n) + 'tocar a; ' + '} '.repeat(n) + '}';
test(`anidamiento: ${MAX_ANIDAMIENTO} niveles de repetir se aceptan`, () => {
  const r = analizar(anidar(MAX_ANIDAMIENTO));
  assert.deepEqual(r.erroresSintacticos, []);
});
test('anidamiento: un nivel más da un error del usuario (no una excepción) y el resto se analiza', () => {
  const r = analizar(anidar(MAX_ANIDAMIENTO + 1) + '\ntempo = 90bpm;');
  assert.equal(r.erroresSintacticos.length, 1);
  assert.match(r.erroresSintacticos[0], /bloques 'repetir' anidados más de 200 niveles/);
  assert.equal(r.arbol.hijos.at(-1).tipo, 'DeclTempo');            // lo que sigue sigue analizándose
});
test('anidamiento extremo (50 000 niveles) no revienta la pila', () => {
  const r = analizar(anidar(50000));
  assert.equal(r.erroresSintacticos.length, 1);
  assert.equal(r.arbol.tipo, 'Programa');
});
test('entradas enormes se procesan sin problema', () => {
  assert.equal(analizar('patron a { C4 1/4, E4 1/4; }\n'.repeat(5000)).arbol.hijos.length, 5000);
  assert.equal(analizar('{'.repeat(20000)).erroresSintacticos.length, 1);
});
test('con saltos \\r\\n las posiciones de los errores sintácticos son las correctas', () => {
  const d = analizar('tempo = 120bpm;\r\ncompas = 4/4;\r\ntempo 5;').detallesSintacticos[0];
  assert.deepEqual([d.linea, d.columna], [3, 7]);
});
test('arbolATexto: una línea por nodo, con sangría y posición', () => {
  const texto = arbolATexto(analizar('tempo = 90bpm;').arbol);
  assert.equal(texto, 'Programa  [1:1]\n  DeclTempo bpm=90  [1:1]');
  assert.match(arbolATexto(analizar('patron a { C4 1/4 forte; }').arbol), /Nota nota="C4".*dinamica="forte"/);
});
