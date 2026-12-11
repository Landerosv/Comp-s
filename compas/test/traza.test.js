import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { E, transicion } from '../src/automata.js';
import { tokenizar } from '../src/lexer.js';
import { T } from '../src/tokens.js';
import { Q, ARISTAS, NUM_ESTADOS, trazarLexema, trazarTexto } from '../src/traza.js';

const MUESTRA = [];
for (let c = 32; c < 127; c++) MUESTRA.push(String.fromCharCode(c));
MUESTRA.push('\t', '\r', '\n', 'á', 'ñ', '🎵');

test('cada estado del código tiene número q', () => {
  for (const e of Object.values(E)) assert.ok(e in Q, `falta ${e}`);
  assert.equal(new Set(Object.values(Q)).size, NUM_ESTADOS);
});

test('las aristas del diagrama son exactamente las transiciones de δ', () => {
  const reales = new Set();
  for (const e of Object.values(E))
    for (const c of MUESTRA) {
      const s = transicion(e, c);
      if (s !== undefined) reales.add(`${Q[e]}>${Q[s]}`);
    }
  const dibujadas = new Set(ARISTAS.map((a) => `${a.de}>${a.a}`));
  assert.equal(dibujadas.size, ARISTAS.length, 'arista repetida');
  assert.deepEqual([...dibujadas].sort(), [...reales].sort());
});

test('trazarTexto reproduce exactamente los tokens del lexer', () => {
  for (const texto of [readFileSync('ejemplos/pieza.compas', 'utf8'), 'tempo2 = 120bmp @ 007 // x\r\n"sin cierre', '']) {
    const trazas = trazarTexto(texto);
    assert.equal(trazas.map((t) => t.lexema).join(''), texto);
    const sinBlancos = trazas.filter((t) => t.tipo !== T.AUX_ESPACIO && t.tipo !== T.AUX_COMENTARIO);
    const tokens = tokenizar(texto).tokens.filter((t) => t.tipo !== T.TK_FNA);
    assert.deepEqual(sinBlancos.map((t) => [t.tipo, t.inicio, t.fin]), tokens.map((t) => [t.tipo, t.inicio, t.fin]));
  }
});

test('traza con retroceso: 120bmp', () => {
  const t = trazarLexema('120bmp', 0);
  assert.equal(t.lexema, '120');
  assert.equal(t.tipo, T.LIT_ENTERO);
  assert.deepEqual(t.pasos.map((p) => [p.desde, p.caracter, p.hacia]),
    [[0, '1', 5], [5, '2', 5], [5, '0', 5], [5, 'b', 10], [10, 'm', null]]);
  assert.equal(t.aceptado, 2);
  assert.equal(t.qFinal, 5);
  assert.equal(t.retroceso, 1);
});

test('reservada y error léxico', () => {
  const r = trazarLexema('tempo ', 0);
  assert.equal(r.tipo, T.PR_TEMPO);
  assert.ok(r.reservada);
  const e = trazarLexema('@x', 0);
  assert.equal(e.tipo, T.AUX_ERROR);
  assert.equal(e.lexema, '@');
  assert.equal(e.aceptado, null);
  assert.deepEqual(e.pasos, [{ desde: 0, caracter: '@', hacia: null, posicion: 0 }]);
});
