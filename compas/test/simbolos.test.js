import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { analizar, tokenizar, analizarSintactico, buscarSimbolo, TablaSimbolos, T } from '../src/index.js';

const pieza = readFileSync(new URL('../ejemplos/pieza.compas', import.meta.url), 'utf8');
const tabla = (txt) => analizar(txt).tablaSimbolos;
const fila = (s) => [s.numero, s.nombre, s.tipo, s.renglon, s.columna];
const ids = (t) => t.simbolos.filter((s) => s.token === T.ID);          // las filas de identificadores
const PR = 'palabra reservada';

// ---------- Fase léxica: crea la tabla ----------
test('la tabla empieza vacía: solo entran los lexemas que aparecen en el programa', () => {
  assert.deepEqual(new TablaSimbolos().simbolos, []);
  assert.deepEqual(tabla('').simbolos, []);
  assert.ok(!tabla(pieza).simbolos.some((s) => s.nombre === 'medio'));   // reservada que no se usa
});

test('las columnas siguen siendo #, nombre, tipo, renglón y columna', () => {
  for (const s of tabla(pieza).simbolos)
    assert.deepEqual(Object.keys(s).sort(), ['columna', 'fin', 'inicio', 'nombre', 'numero', 'redeclaraciones', 'renglon', 'tipo']);
});

test('el léxico inserta cada ID una sola vez, sin tipo todavía', () => {
  const { tablaSimbolos: t } = tokenizar(pieza);
  assert.deepEqual(ids(t).map(fila), [
    [8, 'melodia', null, 5, 8],
    [20, 'final', null, 11, 8],
    [26, 'piano', null, 16, 7],
  ]);
});

test('el léxico distingue reservadas de identificadores', () => {
  const { tokens, tablaSimbolos: t } = tokenizar('tempo tempo2 compas');
  assert.deepEqual(tokens.filter((x) => x.tipo !== T.TK_FNA).map((x) => [x.lexema, x.tipo]),
    [['tempo', 'PR_TEMPO'], ['tempo2', 'ID'], ['compas', 'PR_COMPAS']]);
  assert.deepEqual(t.simbolos.map(fila), [[1, 'tempo', PR, 1, 1], [2, 'tempo2', null, 1, 7], [3, 'compas', PR, 1, 14]]);
});

test('cada token ID apunta a su fila (los demás tokens llevan su propio lexema)', () => {
  const { tokens } = tokenizar(pieza);
  assert.deepEqual(tokens.filter((x) => x.tipo === T.ID).map((x) => [x.lexema, x.simbolo]),
    [['melodia', 8], ['final', 20], ['piano', 26], ['melodia', 8], ['melodia', 8], ['final', 20]]);
  assert.ok(tokens.filter((x) => x.tipo !== T.ID).every((x) => x.simbolo === undefined));
});

test('todos los lexemas entran a la tabla, cada uno una sola vez, en orden de aparición', () => {
  const t = tabla('tempo = 120bpm; compas = 4/4; pista p "Intro" { }');
  assert.deepEqual(t.simbolos.map(fila), [
    [1, 'tempo', PR, 1, 1],
    [2, '=', 'operador', 1, 7],
    [3, '120bpm', 'literal tempo', 1, 9],
    [4, ';', 'delimitador', 1, 15],
    [5, 'compas', PR, 1, 17],
    [6, '4/4', 'literal fracción', 1, 26],
    [7, 'pista', PR, 1, 31],
    [8, 'p', 'pista', 1, 37],
    [9, '"Intro"', 'literal cadena', 1, 39],
    [10, '{', 'delimitador', 1, 47],
    [11, '}', 'delimitador', 1, 49],
  ]);
});

test('los espacios, los comentarios y los errores léxicos no entran a la tabla', () => {
  assert.deepEqual(tabla('// nota\n  tempo = 90bpm; @').simbolos.map((s) => s.nombre), ['tempo', '=', '90bpm', ';']);
});

// ---------- Fase sintáctica: la completa ----------
test('el sintáctico completa la MISMA tabla que creó el léxico', () => {
  const lex = tokenizar(pieza);
  const s = analizarSintactico(lex.tokens, lex.tablaSimbolos);
  assert.equal(s.tablaSimbolos, lex.tablaSimbolos);
});

test('pieza de ejemplo: tabla completa', () => {
  const t = tabla(pieza);
  assert.deepEqual(t.simbolos.map(fila), [
    [1, 'tempo', PR, 2, 1], [2, '=', 'operador', 2, 7], [3, '120bpm', 'literal tempo', 2, 9], [4, ';', 'delimitador', 2, 15],
    [5, 'compas', PR, 3, 1], [6, '4/4', 'literal fracción', 3, 10],
    [7, 'patron', PR, 5, 1], [8, 'melodia', 'patrón', 5, 8], [9, '{', 'delimitador', 5, 16],
    [10, 'C4', 'literal nota', 6, 5], [11, '1/4', 'literal fracción', 6, 8], [12, ',', 'delimitador', 6, 11],
    [13, 'E4', 'literal nota', 6, 13], [14, 'G4', 'literal nota', 6, 21], [15, '1/2', 'literal fracción', 6, 24],
    [16, 'silencio', PR, 7, 5], [17, 'C#5', 'literal nota', 8, 5], [18, 'forte', PR, 8, 13], [19, '}', 'delimitador', 9, 1],
    [20, 'final', 'patrón', 11, 8], [21, '1/8', 'literal fracción', 12, 16], [22, 'F4', 'literal nota', 12, 21],
    [23, 'suave', PR, 13, 5], [24, '<', 'operador', 13, 11],
    [25, 'pista', PR, 16, 1], [26, 'piano', 'pista', 16, 7], [27, '"Intro"', 'literal cadena', 16, 13],
    [28, 'repetir', PR, 17, 5], [29, '4', 'literal entero', 17, 13], [30, 'tocar', PR, 18, 9],
    [31, '+', 'operador', 20, 19], [32, '2', 'literal entero', 20, 21], [33, '-', 'operador', 21, 17],
    [34, '3', 'literal entero', 21, 19], [35, '->', 'operador', 22, 20], [36, '97.5bpm', 'literal tempo', 22, 23],
  ]);
  assert.deepEqual(t.sinDefinir, []);
  assert.ok(t.simbolos.every((s) => s.redeclaraciones.length === 0));
});

test('un nombre usado antes de declararse: el léxico lo inserta en su primer uso y el sintáctico mueve la posición a la declaración', () => {
  const t = tabla('pista p { tocar a; }\npatron a { C4 1/4; }');
  assert.deepEqual(ids(t).map(fila), [
    [2, 'p', 'pista', 1, 7],
    [5, 'a', 'patrón', 2, 8],
  ]);
  assert.deepEqual(t.sinDefinir, []);
});

test('un nombre que nunca se declara se queda sin tipo y su uso va a sinDefinir', () => {
  const t = tabla('pista p { tocar x; }');
  assert.deepEqual(ids(t).map(fila), [[2, 'p', 'pista', 1, 7], [5, 'x', null, 1, 17]]);
  assert.deepEqual(t.sinDefinir.map((u) => [u.nombre, u.simbolo, u.renglon, u.columna]), [['x', 5, 1, 17]]);
  assert.equal(buscarSimbolo(t, 'x'), null);          // buscar solo encuentra nombres declarados
});

test('buscar encuentra los nombres declarados y las palabras reservadas (no los literales ni los signos)', () => {
  const t = tabla('tempo = 90bpm;\npatron a { C4 1/4; }\npista q { tocar a; }');
  assert.equal(buscarSimbolo(t, 'a').tipo, 'patrón');
  assert.equal(buscarSimbolo(t, 'q').tipo, 'pista');
  assert.equal(buscarSimbolo(t, 'tempo').tipo, PR);
  assert.equal(buscarSimbolo(t, 'nadie'), null);
  assert.equal(buscarSimbolo(t, 'C4'), null);
  assert.equal(buscarSimbolo(t, ';'), null);
});

test('las posiciones apuntan al lexema en el texto', () => {
  const t = tabla(pieza);
  for (const s of t.simbolos) assert.equal(pieza.slice(s.inicio, s.fin), s.nombre);
  for (const u of t.usos) assert.equal(pieza.slice(u.inicio, u.fin), u.nombre);
});

test('usos: cada tocar apunta a su fila, con transposición y repeticiones', () => {
  assert.deepEqual(tabla(pieza).usos.map((u) => [u.nombre, u.simbolo, u.renglon, u.transposicion, u.repeticiones]), [
    ['melodia', 8, 18, 0, 4], ['melodia', 8, 20, 2, 1], ['final', 20, 21, -3, 1]]);
  const t = tabla('patron a { C4 1/4; } pista p { repetir 2 { repetir 3 { tocar a; } } tocar a; }');
  assert.deepEqual(t.usos.map((u) => u.repeticiones), [6, 1]);
});

test('mismo nombre declarado dos veces: se conserva el primero y se anota la redeclaración', () => {
  const t = tabla('patron a { C4 1/4; }\npatron a { D4 1/4, E4 1/4; }\npista a { }');
  assert.equal(ids(t).length, 1);
  const a = buscarSimbolo(t, 'a');
  assert.deepEqual([a.tipo, a.renglon], ['patrón', 1]);
  assert.deepEqual(a.redeclaraciones.map((r) => [r.renglon, r.columna, r.tipo]), [[2, 8, 'patrón'], [3, 7, 'pista']]);
});

test('una palabra reservada queda con la posición de su primera aparición', () => {
  const t = tabla('pista p { tempo = 80bpm; }\ntempo = 90bpm;');
  assert.deepEqual(fila(buscarSimbolo(t, 'tempo')), [4, 'tempo', PR, 1, 11]);
});

test('patrón vacío, programa vacío y programa con errores', () => {
  assert.deepEqual(fila(buscarSimbolo(tabla('patron v { }'), 'v')), [2, 'v', 'patrón', 1, 8]);
  const r = analizar('patron a { C4 silencio 1/2; D4 1/4; } pista p { tocar a; }');
  assert.ok(r.erroresSintacticos.length > 0);
  assert.equal(buscarSimbolo(r.tablaSimbolos, 'a').tipo, 'patrón');
  assert.deepEqual(r.tablaSimbolos.sinDefinir, []);
});

test('el parser también funciona sin la tabla del léxico (crea una propia)', () => {
  const { tokens } = tokenizar('patron a { C4 1/4; }');
  for (const x of tokens) delete x.simbolo;
  const s = analizarSintactico(tokens);
  assert.deepEqual(ids(s.tablaSimbolos).map(fila), [[1, 'a', 'patrón', 1, 8]]);
});
