import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { analizar, construirTablaSimbolos, describirSimbolo } from '../src/index.js';

const pieza = readFileSync(new URL('../ejemplos/pieza.compas', import.meta.url), 'utf8');
const tabla = (txt) => analizar(txt).tablaSimbolos;
const buscar = (t, categoria, nombre) => t.simbolos.find((s) => s.categoria === categoria && s.nombre === nombre);

test('pieza de ejemplo: símbolos, detalle y usos', () => {
  const t = tabla(pieza);
  assert.deepEqual(t.simbolos.map((s) => `${s.categoria}:${s.nombre}`),
    ['tempo:tempo', 'compas:compas', 'patron:melodia', 'patron:final', 'pista:piano']);
  assert.deepEqual(t.sinDefinir, []);

  const mel = buscar(t, 'patron', 'melodia');
  assert.deepEqual([mel.notas, mel.silencios, mel.cambiosDinamica], [4, 1, 0]);
  assert.deepEqual(mel.referencias.map((r) => [r.linea, r.columna, r.repeticiones, r.transposicion]),
    [[18, 15, 4, 0], [20, 11, 1, 2]]);
  assert.equal(mel.referencias[0].pista, 'piano');

  const fin = buscar(t, 'patron', 'final');
  assert.deepEqual([fin.notas, fin.silencios, fin.cambiosDinamica], [4, 0, 1]);
  assert.deepEqual(fin.referencias.map((r) => [r.linea, r.transposicion]), [[21, -3]]);

  const pis = buscar(t, 'pista', 'piano');
  assert.equal(pis.titulo, 'Intro');
  assert.deepEqual(pis.patrones, ['melodia', 'final']);
  assert.equal(pis.cambiosTempo, 1);

  assert.equal(buscar(t, 'tempo', 'tempo').valor, 120);
  assert.deepEqual(buscar(t, 'compas', 'compas').valor, { numerador: 4, denominador: 4 });
});

test('la posición del símbolo apunta a su nombre en el texto', () => {
  const t = tabla(pieza);
  for (const s of t.simbolos.filter((x) => x.categoria === 'patron' || x.categoria === 'pista')) {
    assert.equal(pieza.slice(s.inicio, s.fin), s.nombre);
  }
  const r = buscar(t, 'patron', 'melodia').referencias[1];
  assert.equal(pieza.slice(r.inicio, r.fin), 'melodia');
});

test('un patrón declarado dos veces queda registrado, sin lanzar error', () => {
  const t = tabla('patron a { C4 1/4; } patron a { D4 1/4, E4 1/4; }');
  const a = buscar(t, 'patron', 'a');
  assert.equal(a.declaraciones.length, 2);
  assert.equal(t.simbolos.filter((s) => s.nombre === 'a').length, 1);
  assert.equal(a.notas, 3);   // acumula ambas declaraciones
});

test('tocar un patrón inexistente aparece en sinDefinir', () => {
  const t = tabla('pista p { tocar x; }');
  assert.deepEqual(t.sinDefinir.map((u) => [u.nombre, u.linea, u.columna, u.pista]), [['x', 1, 17, 'p']]);
  assert.equal(buscar(t, 'pista', 'p').patrones[0], 'x');
});

test('repeticiones anidadas se multiplican', () => {
  const t = tabla('patron a { C4 1/4; } pista p { repetir 2 { repetir 3 { tocar a; } } }');
  assert.equal(buscar(t, 'patron', 'a').referencias[0].repeticiones, 6);
});

test('tempo repetido: vale el último; sin declaraciones no hay símbolos', () => {
  assert.equal(buscar(tabla('tempo = 90bpm; tempo = 100bpm;'), 'tempo', 'tempo').valor, 100);
  assert.deepEqual(tabla('').simbolos, []);
});

test('árboles con errores sintácticos y árbol nulo no rompen la tabla', () => {
  const r = analizar('patron a { C4 silencio 1/2; D4 1/4; } pista p { tocar a; }');
  assert.ok(r.erroresSintacticos.length > 0);
  assert.equal(buscar(r.tablaSimbolos, 'patron', 'a').referencias.length, 1);
  assert.deepEqual(construirTablaSimbolos(null), { simbolos: [], sinDefinir: [] });
});

test('describirSimbolo da un texto por categoría', () => {
  const t = tabla(pieza);
  assert.equal(describirSimbolo(buscar(t, 'patron', 'melodia')), '4 notas, 1 silencios, 0 cambios de dinámica');
  assert.equal(describirSimbolo(buscar(t, 'pista', 'piano')), 'título "Intro", toca: melodia, final');
  assert.equal(describirSimbolo(buscar(t, 'tempo', 'tempo')), '120 bpm');
  assert.equal(describirSimbolo(buscar(t, 'compas', 'compas')), '4/4');
  assert.equal(describirSimbolo({ categoria: 'x' }), '');
  assert.equal(describirSimbolo({ categoria: 'pista', patrones: [], titulo: null }), 'toca: —');
});
