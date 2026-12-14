import { test } from 'node:test';
import assert from 'node:assert/strict';
import { analizar } from '../src/index.js';
import { sugerir } from '../src/autocompletar.js';

// `|` marca el cursor.
function opciones(conCursor, op) {
  const cursor = conCursor.indexOf('|');
  const texto = conCursor.replace('|', '');
  const r = sugerir(texto, cursor, analizar(texto), op);
  return r && r.opciones.map((o) => (o.clase === 'correccion' ? `✎${o.texto}` : o.texto));
}

test('al escribir, sugiere las palabras reservadas que empiezan igual', () => {
  assert.deepEqual(opciones('t|'), ['tempo', 'tocar']);
  assert.deepEqual(opciones('te|'), ['tempo']);
  assert.deepEqual(opciones('comp|'), ['compas']);
  assert.deepEqual(opciones('patron a { C4 1/4 f| }'), ['forte']);
  assert.deepEqual(opciones('pista p { r| }'), ['repetir']);
});

test('después de tocar, sugiere los patrones declarados', () => {
  const base = 'patron melodia { C4 1/4; }\npatron final { D4 1/4; }\n';
  assert.deepEqual(opciones(`${base}pista p { tocar m| }`), ['melodia']);
  assert.deepEqual(opciones(`${base}pista p { tocar | }`, { forzar: true }), ['melodia', 'final']);
});

test('reservada mal escrita: la corrección va primero', () => {
  assert.deepEqual(opciones('compsa|'), ['✎compas']);
  assert.deepEqual(opciones('com|psa = 4/4;'), ['✎compas']);     // el cursor puede estar en medio de la palabra
  assert.deepEqual(opciones('pista p { tocr| melodia; }'), ['✎tocar']);
});

test('con el cursor sobre una reservada marcada como mal escrita, solo ofrece la corrección', () => {
  assert.deepEqual(opciones('comp|sa = 4/4;', { soloCorreccion: true }), ['✎compas']);
  assert.equal(opciones('tem|po = 90bpm;', { soloCorreccion: true }), null);
  assert.equal(opciones('patron comp|sa { }', { soloCorreccion: true }), null);   // ahí es un nombre válido
});

test('el reemplazo cubre la palabra completa, aunque el cursor esté en medio', () => {
  const texto = 'compsa = 4/4;';
  const r = sugerir(texto, 3, analizar(texto));
  assert.deepEqual([r.inicio, r.fin, r.palabra], [0, 6, 'compsa']);
});

test('no sugiere nada donde no tiene sentido', () => {
  assert.equal(opciones('tempo|'), null);                      // ya está completa
  assert.equal(opciones('patron t|'), null);                   // está inventando un nombre
  assert.equal(opciones('pista p|'), null);
  assert.equal(opciones('// te|'), null);                      // comentario
  assert.equal(opciones('pista p "te|" { }'), null);           // cadena
  assert.equal(opciones('patron a { C4| 1/4; }'), null);       // una nota no es palabra
  assert.equal(opciones('|'), null);                           // sin escribir nada (salvo Ctrl+Espacio)
});

test('Ctrl+Espacio sin palabra: todas las reservadas', () => {
  assert.deepEqual(opciones('|', { forzar: true }),
    ['compas', 'forte', 'medio', 'patron', 'pista', 'repetir', 'silencio', 'suave', 'tempo', 'tocar']);
});
