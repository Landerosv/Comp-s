import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { analizar, construirTablaSimbolos, buscarSimbolo } from '../src/index.js';

const pieza = readFileSync(new URL('../ejemplos/pieza.compas', import.meta.url), 'utf8');
const tabla = (txt) => analizar(txt).tablaSimbolos;
const fila = (s) => [s.numero, s.nombre, s.tipo, s.valor, s.ambito, s.renglon, s.columna];

test('pieza de ejemplo: nombre, tipo, valor, ámbito, renglón y columna', () => {
  const t = tabla(pieza);
  assert.deepEqual(t.simbolos.map(fila), [
    [1, 'tempo', 'tempo (bpm)', '120', 'global', 2, 1],
    [2, 'compas', 'compás', '4/4', 'global', 3, 1],
    [3, 'melodia', 'patrón', 'duración 2', 'global', 5, 8],
    [4, 'final', 'patrón', 'duración 1', 'global', 11, 8],
    [5, 'piano', 'pista', '"Intro"', 'global', 16, 7],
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

test('buscar: primero el ámbito actual y luego el global', () => {
  const t = tabla('tempo = 90bpm;\npatron a { C4 1/4; }\npista p { tempo = 80bpm; }\npista q { tocar a; }');
  assert.equal(buscarSimbolo(t, 'tempo', 'pista p').valor, '80');     // el local oculta al global
  assert.equal(buscarSimbolo(t, 'tempo', 'pista q').valor, '90');     // q no tiene tempo propio: global
  assert.equal(buscarSimbolo(t, 'tempo').valor, '90');
  assert.equal(buscarSimbolo(t, 'a', 'pista q').tipo, 'patrón');      // los patrones son globales
  assert.equal(buscarSimbolo(t, 'nadie', 'pista q'), null);
  assert.equal(buscarSimbolo(t, 'nadie'), null);
});

test('las posiciones apuntan al nombre en el texto', () => {
  const t = tabla(pieza);
  for (const s of t.simbolos) assert.equal(pieza.slice(s.inicio, s.fin), s.nombre);
  for (const u of t.usos) assert.equal(pieza.slice(u.inicio, u.fin), u.nombre);
});

test('usos: cada tocar con su ámbito, transposición y repeticiones (los repetir anidados se multiplican)', () => {
  assert.deepEqual(tabla(pieza).usos.map((u) => [u.nombre, u.ambito, u.renglon, u.transposicion, u.repeticiones]), [
    ['melodia', 'pista piano', 18, 0, 4], ['melodia', 'pista piano', 20, 2, 1], ['final', 'pista piano', 21, -3, 1]]);
  const t = tabla('patron a { C4 1/4; } pista p { repetir 2 { repetir 3 { tocar a; } } }');
  assert.equal(t.usos[0].repeticiones, 6);
});

test('mismo nombre dos veces en el mismo ámbito: se conserva el primero y se anota la redeclaración', () => {
  const t = tabla('patron a { C4 1/4; }\npatron a { D4 1/4, E4 1/4; }\npista a { }');
  assert.equal(t.simbolos.length, 1);
  const a = buscarSimbolo(t, 'a');
  assert.equal(a.valor, 'duración 1/4');
  assert.deepEqual(a.redeclaraciones.map((r) => [r.renglon, r.columna, r.tipo]), [[2, 8, 'patrón'], [3, 7, 'pista']]);
});

test('tempo asignado varias veces en un mismo ámbito: una sola fila y vale el último', () => {
  const t = tabla('tempo = 90bpm;\ntempo = 100bpm;\npista p { tempo = 80bpm; repetir 2 { tempo = 70bpm -> 60bpm; } }');
  assert.deepEqual(t.simbolos.map(fila), [
    [1, 'tempo', 'tempo (bpm)', '100', 'global', 1, 1],
    [2, 'p', 'pista', '—', 'global', 3, 7],
    [3, 'tempo', 'tempo (bpm)', '70 → 60', 'pista p', 3, 11],
  ]);
});

test('tocar un nombre que no está en la tabla va a sinDefinir; se puede tocar antes de declarar', () => {
  const t = tabla('pista p { tocar x; tocar a; }\npatron a { C4 1/4; }');
  assert.deepEqual(t.sinDefinir.map((u) => [u.nombre, u.renglon, u.columna, u.ambito]), [['x', 1, 17, 'pista p']]);
});

test('patrón vacío, programa vacío, árbol con errores y árbol nulo', () => {
  assert.equal(buscarSimbolo(tabla('patron v { }'), 'v').valor, 'duración 0');
  assert.equal(buscarSimbolo(tabla('patron v { suave < forte; }'), 'v').valor, 'duración 0');
  assert.deepEqual(tabla('').simbolos, []);
  const r = analizar('patron a { C4 silencio 1/2; D4 1/4; } pista p { tocar a; }');
  assert.ok(r.erroresSintacticos.length > 0);
  assert.equal(buscarSimbolo(r.tablaSimbolos, 'a').valor, 'duración 1/4');
  assert.deepEqual(r.tablaSimbolos.sinDefinir, []);
  assert.deepEqual(construirTablaSimbolos(null), { simbolos: [], usos: [], sinDefinir: [] });
});
