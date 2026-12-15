import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { analizar, filasSimbolos, CATALOGO, ACCION, T } from '../src/index.js';

const pieza = readFileSync(new URL('../ejemplos/pieza.compas', import.meta.url), 'utf8');
const fila = (f) => [f.numero, f.token, f.lexema, f.valor, f.renglon, f.columna];

// ---------- Tabla de símbolos: cada lexema reconocido, en orden ----------
test('la tabla de símbolos tiene una fila por cada lexema, en orden y con repeticiones', () => {
  // columnas: #, token, lexema, valor, renglón, columna
  const filas = filasSimbolos(analizar('tempo = 120bpm;\ntempo = 90bpm;').tokens);
  assert.deepEqual(Object.keys(filas[0]), ['numero', 'token', 'lexema', 'valor', 'renglon', 'columna', 'inicio', 'fin']);
  assert.deepEqual(filas.map(fila), [
    [1, 'PR_TEMPO', 'tempo', null, 1, 1],
    [2, 'OP_ASIGNA', '=', null, 1, 7],
    [3, 'LIT_TEMPO', '120bpm', 120, 1, 9],
    [4, 'DEL_PUNTO_COMA', ';', null, 1, 15],
    [5, 'PR_TEMPO', 'tempo', null, 2, 1],
    [6, 'OP_ASIGNA', '=', null, 2, 7],
    [7, 'LIT_TEMPO', '90bpm', 90, 2, 9],
    [8, 'DEL_PUNTO_COMA', ';', null, 2, 14],
  ]);
});

test('los espacios, los comentarios y los errores léxicos no entran a la tabla de símbolos', () => {
  const r = analizar('// hola\npatron @ a { }');
  assert.equal(r.erroresLexicos.length, 1);
  assert.deepEqual(filasSimbolos(r.tokens).map((f) => f.lexema), ['patron', 'a', '{', '}']);
});

test('la tabla de símbolos de la pieza es la secuencia que recibe el sintáctico', () => {
  const r = analizar(pieza);
  const filas = filasSimbolos(r.tokens);
  assert.equal(filas.length, 76);
  assert.deepEqual(filas.map((f) => f.token), r.tokens.filter((t) => t.tipo !== T.TK_FNA).map((t) => t.tipo));
  for (const f of filas) assert.equal(pieza.slice(f.inicio, f.fin), f.lexema);
});

// ---------- Tabla de tokens: catálogo del lenguaje ----------
test('la tabla de tokens tiene cada tipo de token una vez, con patrón, ejemplo, acción y descripción', () => {
  const tipos = Object.values(T).filter((t) => t !== T.TK_FNA);
  assert.deepEqual(CATALOGO.map((c) => c.token).sort(), [...tipos].sort());
  for (const c of CATALOGO) {
    for (const campo of ['categoria', 'patron', 'ejemplo', 'accion', 'descripcion']) assert.ok(c[campo], `${c.token} sin ${campo}`);
    assert.equal(c.accion, ACCION[c.token]);
  }
  assert.equal(CATALOGO.find((c) => c.token === 'LIT_TEMPO').patron, '[1-9][0-9]*(\\.[0-9]+)?bpm');
});
