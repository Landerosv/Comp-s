import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { analizar, tokenizar, analizarSintactico, buscarSimbolo, T } from '../src/index.js';

const pieza = readFileSync(new URL('../ejemplos/pieza.compas', import.meta.url), 'utf8');
const tabla = (txt) => analizar(txt).tablaSimbolos;
const fila = (s) => [s.numero, s.nombre, s.tipo, s.valor, s.ambito, s.renglon, s.columna];

// ---------- Fase léxica: crea la tabla ----------
test('el léxico crea la tabla: inserta cada ID una sola vez, sin tipo todavía', () => {
  const { tablaSimbolos: t } = tokenizar(pieza);
  assert.deepEqual(t.simbolos.map(fila), [
    [1, 'melodia', null, null, null, 5, 8],
    [2, 'final', null, null, null, 11, 8],
    [3, 'piano', null, null, null, 16, 7],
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

test('pieza de ejemplo: tabla completa', () => {
  const t = tabla(pieza);
  assert.deepEqual(t.simbolos.map(fila), [
    [1, 'melodia', 'patrón', 'duración 2', 'global', 5, 8],
    [2, 'final', 'patrón', 'duración 1', 'global', 11, 8],
    [3, 'piano', 'pista', '"Intro"', 'global', 16, 7],
    [4, 'tempo', 'tempo (bpm)', '120', 'global', 2, 1],
    [5, 'compas', 'compás', '4/4', 'global', 3, 1],
    [6, 'tempo', 'tempo (bpm)', '120 → 97.5', 'pista piano', 22, 5],
  ]);
  assert.deepEqual(t.sinDefinir, []);
  assert.ok(t.simbolos.every((s) => s.redeclaraciones.length === 0));
});

test('atributos en crudo para el semántico', () => {
  const t = tabla(pieza);
  assert.deepEqual(buscarSimbolo(t, 'melodia').atributos, { eventos: 5, duracion: { numerador: 2, denominador: 1 } });
  assert.deepEqual(buscarSimbolo(t, 'compas').atributos, { numerador: 4, denominador: 4 });
  assert.deepEqual(buscarSimbolo(t, 'tempo', 'pista piano').atributos, { bpm: 120, hasta: 97.5 });
  assert.equal(buscarSimbolo(t, 'piano').atributos.titulo, 'Intro');
});

test('un nombre usado antes de declararse: el léxico lo inserta en su primer uso y el sintáctico mueve la posición a la declaración', () => {
  const t = tabla('pista p { tocar a; }\npatron a { C4 1/4; }');
  assert.deepEqual(t.simbolos.map(fila), [
    [1, 'p', 'pista', '—', 'global', 1, 7],
    [2, 'a', 'patrón', 'duración 1/4', 'global', 2, 8],
  ]);
  assert.deepEqual(t.sinDefinir, []);
});

test('un nombre que nunca se declara se queda sin tipo y su uso va a sinDefinir', () => {
  const t = tabla('pista p { tocar x; }');
  assert.deepEqual(fila(buscarSimbolo(t, 'p')), [1, 'p', 'pista', '—', 'global', 1, 7]);
  assert.deepEqual(fila(t.simbolos[1]), [2, 'x', null, null, null, 1, 17]);
  assert.deepEqual(t.sinDefinir.map((u) => [u.nombre, u.simbolo, u.renglon, u.columna, u.ambito]), [['x', 2, 1, 17, 'pista p']]);
  assert.equal(buscarSimbolo(t, 'x'), null);          // buscar solo encuentra nombres declarados
});

test('buscar: primero el ámbito actual y luego el global', () => {
  const t = tabla('tempo = 90bpm;\npatron a { C4 1/4; }\npista p { tempo = 80bpm; }\npista q { tocar a; }');
  assert.equal(buscarSimbolo(t, 'tempo', 'pista p').valor, '80');
  assert.equal(buscarSimbolo(t, 'tempo', 'pista q').valor, '90');
  assert.equal(buscarSimbolo(t, 'tempo').valor, '90');
  assert.equal(buscarSimbolo(t, 'a', 'pista q').tipo, 'patrón');
  assert.equal(buscarSimbolo(t, 'nadie', 'pista q'), null);
});

test('las posiciones apuntan al nombre en el texto', () => {
  const t = tabla(pieza);
  for (const s of t.simbolos) assert.equal(pieza.slice(s.inicio, s.fin), s.nombre);
  for (const u of t.usos) assert.equal(pieza.slice(u.inicio, u.fin), u.nombre);
});

test('usos: cada tocar apunta a su fila, con ámbito, transposición y repeticiones', () => {
  assert.deepEqual(tabla(pieza).usos.map((u) => [u.nombre, u.simbolo, u.ambito, u.renglon, u.transposicion, u.repeticiones]), [
    ['melodia', 1, 'pista piano', 18, 0, 4], ['melodia', 1, 'pista piano', 20, 2, 1], ['final', 2, 'pista piano', 21, -3, 1]]);
  const t = tabla('patron a { C4 1/4; } pista p { repetir 2 { repetir 3 { tocar a; } } tocar a; }');
  assert.deepEqual(t.usos.map((u) => u.repeticiones), [6, 1]);
});

test('mismo nombre declarado dos veces: se conserva el primero y se anota la redeclaración', () => {
  const t = tabla('patron a { C4 1/4; }\npatron a { D4 1/4, E4 1/4; }\npista a { }');
  assert.equal(t.simbolos.length, 1);
  const a = buscarSimbolo(t, 'a');
  assert.deepEqual([a.tipo, a.valor], ['patrón', 'duración 1/4']);
  assert.deepEqual(a.redeclaraciones.map((r) => [r.renglon, r.columna, r.tipo]), [[2, 8, 'patrón'], [3, 7, 'pista']]);
});

test('tempo asignado varias veces en un ámbito: una sola fila y vale el último', () => {
  const t = tabla('tempo = 90bpm;\ntempo = 100bpm;\npista p { tempo = 80bpm; repetir 2 { tempo = 70bpm -> 60bpm; } }');
  assert.deepEqual(t.simbolos.map(fila), [
    [1, 'p', 'pista', '—', 'global', 3, 7],
    [2, 'tempo', 'tempo (bpm)', '100', 'global', 1, 1],
    [3, 'tempo', 'tempo (bpm)', '70 → 60', 'pista p', 3, 11],
  ]);
});

test('patrón vacío, programa vacío y programa con errores', () => {
  assert.equal(buscarSimbolo(tabla('patron v { }'), 'v').valor, 'duración 0');
  assert.equal(buscarSimbolo(tabla('patron v { suave < forte; }'), 'v').valor, 'duración 0');
  assert.deepEqual(tabla('').simbolos, []);
  const r = analizar('patron a { C4 silencio 1/2; D4 1/4; } pista p { tocar a; }');
  assert.ok(r.erroresSintacticos.length > 0);
  assert.equal(buscarSimbolo(r.tablaSimbolos, 'a').valor, 'duración 1/4');
  assert.deepEqual(r.tablaSimbolos.sinDefinir, []);
});

test('el parser también funciona sin la tabla del léxico (crea una propia)', () => {
  const { tokens } = tokenizar('patron a { C4 1/4; }');
  for (const t of tokens) delete t.simbolo;
  const s = analizarSintactico(tokens);
  assert.deepEqual(s.tablaSimbolos.simbolos.map(fila), [[1, 'a', 'patrón', 'duración 1/4', 'global', 1, 8]]);
});
