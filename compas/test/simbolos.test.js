import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { analizar, tokenizar, analizarSintactico, buscarSimbolo, T } from '../src/index.js';

const pieza = readFileSync(new URL('../ejemplos/pieza.compas', import.meta.url), 'utf8');
const tabla = (txt) => analizar(txt).tablaSimbolos;
const fila = (s) => [s.numero, s.nombre, s.tipo, s.renglon, s.columna];

// ---------- Fase léxica: crea la tabla ----------
test('el léxico crea la tabla: inserta cada ID una sola vez, sin tipo todavía', () => {
  const { tablaSimbolos: t } = tokenizar(pieza);
  assert.deepEqual(t.simbolos.map(fila), [
    [1, 'melodia', null, 5, 8],
    [2, 'final', null, 11, 8],
    [3, 'piano', null, 16, 7],
  ]);
});

test('cada token ID apunta a su fila; las reservadas y los literales no', () => {
  const { tokens } = tokenizar(pieza);
  const ids = tokens.filter((t) => t.tipo === T.ID);
  assert.deepEqual(ids.map((t) => [t.lexema, t.simbolo]),
    [['melodia', 1], ['final', 2], ['piano', 3], ['melodia', 1], ['melodia', 1], ['final', 2]]);
  assert.ok(tokens.filter((t) => t.tipo !== T.ID).every((t) => t.simbolo === undefined));
});

test('tempo2 es ID y entra a la tabla; tempo es reservada y no', () => {
  const { tablaSimbolos: t } = tokenizar('tempo tempo2');
  assert.deepEqual(t.simbolos.map((s) => s.nombre), ['tempo2']);
});

// ---------- Fase sintáctica: la completa ----------
test('el sintáctico completa la MISMA tabla que creó el léxico', () => {
  const lex = tokenizar(pieza);
  const s = analizarSintactico(lex.tokens, lex.tablaSimbolos);
  assert.equal(s.tablaSimbolos, lex.tablaSimbolos);
});

test('pieza de ejemplo: tabla completa (nombre, tipo, renglón y columna)', () => {
  const t = tabla(pieza);
  assert.deepEqual(t.simbolos.map(fila), [
    [1, 'melodia', 'patrón', 5, 8],
    [2, 'final', 'patrón', 11, 8],
    [3, 'piano', 'pista', 16, 7],
    [4, 'tempo', 'tempo (bpm)', 2, 1],
    [5, 'compas', 'compás', 3, 1],
  ]);
  assert.deepEqual(t.sinDefinir, []);
  assert.ok(t.simbolos.every((s) => s.redeclaraciones.length === 0));
});

test('las filas no guardan valor ni ámbito', () => {
  for (const s of tabla(pieza).simbolos) {
    assert.ok(!('valor' in s) && !('ambito' in s) && !('atributos' in s), s.nombre);
  }
});

test('un nombre usado antes de declararse: el léxico lo inserta en su primer uso y el sintáctico mueve la posición a la declaración', () => {
  const t = tabla('pista p { tocar a; }\npatron a { C4 1/4; }');
  assert.deepEqual(t.simbolos.map(fila), [
    [1, 'p', 'pista', 1, 7],
    [2, 'a', 'patrón', 2, 8],
  ]);
  assert.deepEqual(t.sinDefinir, []);
});

test('un nombre que nunca se declara se queda sin tipo y su uso va a sinDefinir', () => {
  const t = tabla('pista p { tocar x; }');
  assert.deepEqual(fila(buscarSimbolo(t, 'p')), [1, 'p', 'pista', 1, 7]);
  assert.deepEqual(fila(t.simbolos[1]), [2, 'x', null, 1, 17]);
  assert.deepEqual(t.sinDefinir.map((u) => [u.nombre, u.simbolo, u.renglon, u.columna]), [['x', 2, 1, 17]]);
  assert.equal(buscarSimbolo(t, 'x'), null);          // buscar solo encuentra nombres declarados
});

test('buscar encuentra los nombres declarados', () => {
  const t = tabla('tempo = 90bpm;\npatron a { C4 1/4; }\npista q { tocar a; }');
  assert.equal(buscarSimbolo(t, 'a').tipo, 'patrón');
  assert.equal(buscarSimbolo(t, 'q').tipo, 'pista');
  assert.equal(buscarSimbolo(t, 'tempo').tipo, 'tempo (bpm)');
  assert.equal(buscarSimbolo(t, 'nadie'), null);
});

test('las posiciones apuntan al nombre en el texto', () => {
  const t = tabla(pieza);
  for (const s of t.simbolos) assert.equal(pieza.slice(s.inicio, s.fin), s.nombre);
  for (const u of t.usos) assert.equal(pieza.slice(u.inicio, u.fin), u.nombre);
});

test('usos: cada tocar apunta a su fila, con transposición y repeticiones', () => {
  assert.deepEqual(tabla(pieza).usos.map((u) => [u.nombre, u.simbolo, u.renglon, u.transposicion, u.repeticiones]), [
    ['melodia', 1, 18, 0, 4], ['melodia', 1, 20, 2, 1], ['final', 2, 21, -3, 1]]);
  const t = tabla('patron a { C4 1/4; } pista p { repetir 2 { repetir 3 { tocar a; } } tocar a; }');
  assert.deepEqual(t.usos.map((u) => u.repeticiones), [6, 1]);
});

test('mismo nombre declarado dos veces: se conserva el primero y se anota la redeclaración', () => {
  const t = tabla('patron a { C4 1/4; }\npatron a { D4 1/4, E4 1/4; }\npista a { }');
  assert.equal(t.simbolos.length, 1);
  const a = buscarSimbolo(t, 'a');
  assert.deepEqual([a.tipo, a.renglon], ['patrón', 1]);
  assert.deepEqual(a.redeclaraciones.map((r) => [r.renglon, r.columna, r.tipo]), [[2, 8, 'patrón'], [3, 7, 'pista']]);
});

test('tempo y compas: una sola fila cada uno, en su primera aparición (también dentro de una pista)', () => {
  const t = tabla('tempo = 90bpm;\ntempo = 100bpm;\npista p { tempo = 80bpm; repetir 2 { tempo = 70bpm -> 60bpm; } }');
  assert.deepEqual(t.simbolos.map(fila), [
    [1, 'p', 'pista', 3, 7],
    [2, 'tempo', 'tempo (bpm)', 1, 1],
  ]);
  assert.deepEqual(tabla('pista p { tempo = 80bpm; }').simbolos.map(fila), [[1, 'p', 'pista', 1, 7], [2, 'tempo', 'tempo (bpm)', 1, 11]]);
});

test('patrón vacío, programa vacío y programa con errores', () => {
  assert.deepEqual(fila(buscarSimbolo(tabla('patron v { }'), 'v')), [1, 'v', 'patrón', 1, 8]);
  assert.deepEqual(tabla('').simbolos, []);
  const r = analizar('patron a { C4 silencio 1/2; D4 1/4; } pista p { tocar a; }');
  assert.ok(r.erroresSintacticos.length > 0);
  assert.equal(buscarSimbolo(r.tablaSimbolos, 'a').tipo, 'patrón');
  assert.deepEqual(r.tablaSimbolos.sinDefinir, []);
});

test('el parser también funciona sin la tabla del léxico (crea una propia)', () => {
  const { tokens } = tokenizar('patron a { C4 1/4; }');
  for (const t of tokens) delete t.simbolo;
  const s = analizarSintactico(tokens);
  assert.deepEqual(s.tablaSimbolos.simbolos.map(fila), [[1, 'a', 'patrón', 1, 8]]);
});
