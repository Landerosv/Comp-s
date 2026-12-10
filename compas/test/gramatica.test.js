import { test } from 'node:test';
import assert from 'node:assert/strict';
import { GRAMATICA } from '../src/gramatica.js';
import { analizarGramatica } from '../src/ll1.js';
import { T } from '../src/tokens.js';

const R = analizarGramatica(GRAMATICA, { terminalesValidos: new Set(Object.values(T)) });
const orden = (set) => [...set].sort();

test('la gramática de Compás es LL(1) (ninguna celda de M tiene dos producciones)', () => {
  assert.deepEqual(R.conflictos, []);
  assert.equal(R.esLL1, true);
  assert.deepEqual(R.inalcanzables, []);
});
test('no terminales anulables (Programa lo es: un archivo vacío es sintácticamente válido)', () => {
  assert.deepEqual(orden(R.anulables), ['Programa', 'CambioTempo', 'DinamicaOpc', 'Declaraciones', 'ListaPatron',
    'ListaPista', 'MasEventos', 'NombrePista', 'Transposicion'].sort());
});
test('FIRST de las reglas principales', () => {
  assert.deepEqual(orden(R.FIRST.get('Declaracion')), [T.PR_COMPAS, T.PR_PATRON, T.PR_PISTA, T.PR_TEMPO].sort());
  assert.deepEqual(orden(R.FIRST.get('InstrPatron')),
    [T.LIT_NOTA, T.PR_SILENCIO, T.PR_FORTE, T.PR_MEDIO, T.PR_SUAVE].sort());
  assert.deepEqual(orden(R.FIRST.get('InstrPista')), [T.PR_TOCAR, T.PR_REPETIR, T.PR_TEMPO].sort());
});
test('FOLLOW de algunas reglas', () => {
  assert.deepEqual(orden(R.FOLLOW.get('Programa')), [T.TK_FNA]);
  assert.deepEqual(orden(R.FOLLOW.get('Evento')), [T.DEL_COMA, T.DEL_PUNTO_COMA].sort());
  assert.deepEqual(orden(R.FOLLOW.get('ListaPista')), [T.DEL_LLAVE_CIERRA]);
  assert.deepEqual(orden(R.FOLLOW.get('Dinamica')),
    [T.DEL_COMA, T.DEL_PUNTO_COMA, T.OP_MENOR, T.OP_MAYOR].sort());
});
test('tabla M: la celda decide una única producción', () => {
  const celda = (A, t) => R.tabla.get(A).get(t);
  assert.equal(celda('InstrPatron', T.LIT_NOTA)?.length, 1);
  assert.notDeepEqual(celda('InstrPatron', T.LIT_NOTA), celda('InstrPatron', T.PR_FORTE));
  assert.equal(celda('InstrPatron', T.PR_TOCAR), undefined);          // error sintáctico
  assert.equal(celda('Declaraciones', T.TK_FNA)?.length, 1);          // ε con $ en FOLLOW
});
test('tokens del lexer que la gramática no usa: solo los paréntesis', () => {
  const sinUsar = Object.values(T).filter((t) => !t.startsWith('AUX_') && !R.terminales.includes(t));
  assert.deepEqual(sinUsar.sort(), [T.DEL_PAREN_ABRE, T.DEL_PAREN_CIERRA].sort());
});

// ---- El verificador detecta gramáticas que NO son LL(1) ----
test('detecta recursión izquierda (gramática de expresiones de la guía de la maestra)', () => {
  const g = { inicio: 'E', fin: '$', reglas: {
    E: [['E', '+', 'T'], ['T']], T: [['T', '*', 'F'], ['F']], F: [['(', 'E', ')'], ['id']] } };
  const r = analizarGramatica(g);
  assert.equal(r.esLL1, false);
  assert.ok(r.conflictos.some((c) => c.noTerminal === 'E' && c.terminal === 'id'));
});
test('detecta prefijo común (S → a b | a c)', () => {
  const r = analizarGramatica({ inicio: 'S', fin: '$', reglas: { S: [['a', 'b'], ['a', 'c']] } });
  assert.equal(r.esLL1, false);
});
test('la versión sin recursión izquierda de esa gramática sí es LL(1)', () => {
  const g = { inicio: 'E', fin: '$', reglas: {
    E: [['T', 'Ep']], Ep: [['+', 'T', 'Ep'], []], T: [['F', 'Tp']], Tp: [['*', 'F', 'Tp'], []],
    F: [['(', 'E', ')'], ['id']] } };
  const r = analizarGramatica(g);
  assert.equal(r.esLL1, true);
  assert.deepEqual(orden(r.FOLLOW.get('E')), ['$', ')']);
});
test('la validación atrapa un token mal escrito', () => {
  assert.throws(() => analizarGramatica({ inicio: 'S', fin: T.TK_FNA, reglas: { S: [[T.PR_TEMPOO]] } },
    { terminalesValidos: new Set(Object.values(T)) }), /undefined/);
  assert.throws(() => analizarGramatica({ inicio: 'S', fin: T.TK_FNA, reglas: { S: [['Inexistente']] } },
    { terminalesValidos: new Set(Object.values(T)) }), /no es un no terminal ni un token/);
});
