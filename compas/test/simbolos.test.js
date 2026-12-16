import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { analizar, tokenizar, analizarSintactico, TablaSimbolos, T } from '../src/index.js';

const pieza = readFileSync(new URL('../ejemplos/pieza.compas', import.meta.url), 'utf8');
const fila = (f) => [f.numero, f.tipo, f.lexema, f.valor, f.linea, f.columna];

// ---------- El léxico crea la tabla ----------
test('el léxico crea la tabla de símbolos: una fila por cada lexema, en orden y con repeticiones', () => {
  const { tablaSimbolos } = tokenizar('tempo = 120bpm;\ntempo = 90bpm;');
  assert.ok(tablaSimbolos instanceof TablaSimbolos);
  assert.deepEqual(tablaSimbolos.filas.map(fila), [
    [1, 'PR_TEMPO', 'tempo', null, 1, 1],
    [2, 'OP_ASIGNA', '=', null, 1, 7],
    [3, 'LIT_TEMPO', '120bpm', 120, 1, 9],
    [4, 'DEL_PUNTO_COMA', ';', null, 1, 15],
    [5, 'PR_TEMPO', 'tempo', null, 2, 1],
    [6, 'OP_ASIGNA', '=', null, 2, 7],
    [7, 'LIT_TEMPO', '90bpm', 90, 2, 9],
    [8, 'DEL_PUNTO_COMA', ';', null, 2, 14],
  ]);
  assert.equal(tablaSimbolos.fin.tipo, T.TK_FNA);          // marca de fin para el sintáctico (no es fila)
});

test('el léxico distingue palabras reservadas de identificadores', () => {
  const { tablaSimbolos } = tokenizar('tempo tempo2 compas');
  assert.deepEqual(tablaSimbolos.filas.map((f) => [f.lexema, f.tipo]),
    [['tempo', 'PR_TEMPO'], ['tempo2', 'ID'], ['compas', 'PR_COMPAS']]);
});

test('los espacios, los comentarios y los errores léxicos no entran a la tabla', () => {
  const { tablaSimbolos, tokens, errores } = tokenizar('// hola\npatron @ a { }');
  assert.equal(errores.length, 1);
  assert.ok(tokens.some((t) => t.tipo === T.AUX_ERROR));   // el error sí está en la lista de tokens
  assert.deepEqual(tablaSimbolos.filas.map((f) => f.lexema), ['patron', 'a', '{', '}']);
  assert.deepEqual(tablaSimbolos.filas.map((f) => f.numero), [1, 2, 3, 4]);
});

test('la tabla vacía: solo la marca de fin', () => {
  const { tablaSimbolos } = tokenizar('');
  assert.deepEqual(tablaSimbolos.filas, []);
  assert.equal(tablaSimbolos.fin.tipo, T.TK_FNA);
});

test('pieza de ejemplo: 76 filas y cada una apunta a su lexema en el texto', () => {
  const { tablaSimbolos } = tokenizar(pieza);
  assert.equal(tablaSimbolos.filas.length, 76);
  tablaSimbolos.filas.forEach((f, i) => {
    assert.equal(f.numero, i + 1);
    assert.equal(pieza.slice(f.inicio, f.fin), f.lexema);
  });
});

// ---------- El sintáctico trabaja con la tabla ----------
test('el sintáctico recibe la tabla de símbolos y la recorre', () => {
  const { tablaSimbolos } = tokenizar(pieza);
  const s = analizarSintactico(tablaSimbolos);
  assert.equal(s.tablaSimbolos, tablaSimbolos);
  assert.equal(s.completo, true);
  assert.deepEqual(s.arbol.hijos.map((n) => n.tipo), ['DeclTempo', 'DeclCompas', 'Patron', 'Patron', 'Pista']);
});

test('el sintáctico solo ve lo que está en la tabla: si se cambia una fila, cambia el análisis', () => {
  const { tablaSimbolos } = tokenizar('tempo = 120bpm;');
  assert.equal(analizarSintactico(tablaSimbolos).completo, true);
  tablaSimbolos.filas.pop();                                // se quita el ';' de la tabla
  const s = analizarSintactico(tablaSimbolos);
  assert.equal(s.completo, false);
  assert.match(s.errores[0], /se esperaba ';'/);
});

test('sin tabla de símbolos no hay análisis sintáctico', () => {
  assert.throws(() => analizarSintactico());
});

test('analizar(): la tabla que muestra la interfaz es la misma que recorrió el sintáctico', () => {
  const r = analizar(pieza);
  assert.equal(r.tablaSimbolos.filas.length, 76);
  assert.deepEqual(r.tablaSimbolos.filas.map((f) => f.tipo), r.tokens.filter((t) => t.tipo !== T.TK_FNA).map((t) => t.tipo));
});
