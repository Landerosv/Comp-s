import { test } from 'node:test';
import assert from 'node:assert/strict';
import { analizar, tokenizar } from '../src/index.js';
import { reservadaParecida, distancia } from '../src/sugerencias.js';

const sugerida = (w) => reservadaParecida(w)?.palabra ?? null;

test('distancia de Damerau-Levenshtein: cambiar, quitar, agregar o intercambiar dos letras cuesta 1', () => {
  assert.equal(distancia('compas', 'compas'), 0);
  assert.equal(distancia('compsa', 'compas'), 1);   // intercambio
  assert.equal(distancia('compa', 'compas'), 1);    // falta una
  assert.equal(distancia('compass', 'compas'), 1);  // sobra una
  assert.equal(distancia('tocr', 'tocar'), 1);
  assert.equal(distancia('fuerte', 'forte'), 2);
});

test('palabras que se parecen a una reservada (los casos de la maestra y otros)', () => {
  for (const [w, r] of [['comp', 'compas'], ['compa', 'compas'], ['compsa', 'compas'], ['compass', 'compas'],
    ['tmpo', 'tempo'], ['temp', 'tempo'], ['patrn', 'patron'], ['pist', 'pista'], ['tocr', 'tocar'], ['toca', 'tocar'],
    ['repetri', 'repetir'], ['rep', 'repetir'], ['silencoi', 'silencio'], ['frote', 'forte'], ['medi', 'medio'], ['suav', 'suave']])
    assert.equal(sugerida(w), r, w);
});

test('palabras que no se parecen a ninguna reservada', () => {
  for (const w of ['melodia', 'final', 'piano', 'intro', 'fuerte', 'a', 'x', 'p2', 'co', 'compas', 'tempo'])
    assert.equal(sugerida(w), null, w);
});

test('el léxico solo anota el parecido: sigue siendo ID y sin error léxico', () => {
  const { tokens, errores } = tokenizar('compsa');
  assert.equal(tokens[0].tipo, 'ID');
  assert.deepEqual(tokens[0].parecida, { palabra: 'compas', tipo: 'PR_COMPAS' });
  assert.deepEqual(errores, []);
});

test('compsa / comp / compa donde va compas: error léxico Y sintáctico, con sugerencia', () => {
  for (const w of ['compsa', 'comp', 'compa']) {
    const r = analizar(`${w} = 4/4;\npatron a { C4 1/4; }`);
    assert.deepEqual(r.erroresLexicos,
      [`Error léxico (línea 1, columna 1): '${w}' no es una palabra reservada; ¿quisiste decir 'compas'?`]);
    assert.equal(r.erroresSintacticos.length, 1);
    assert.match(r.erroresSintacticos[0], new RegExp(`^Error sintáctico \\(línea 1, columna 1\\): .* se encontró '${w}'\\. ¿Quisiste decir 'compas'\\?`));
    assert.deepEqual(r.detallesLexicos.map((d) => [d.linea, d.columna, d.inicio, d.fin]), [[1, 1, 0, w.length]]);
  }
});

test('se recupera usando la reservada sugerida: no hay errores en cascada y el árbol queda bien', () => {
  const r = analizar('compsa = 4/4;\npatron a { C4 1/4; }');
  assert.deepEqual(r.arbol.hijos.map((n) => n.tipo), ['DeclCompas', 'Patron']);
  assert.equal(r.completo, false);
  // la fila de 'compsa' sobra (no era un identificador) y se quita de la tabla
  assert.deepEqual(r.tablaSimbolos.simbolos.filter((s) => s.token === 'ID').map((s) => [s.numero, s.nombre, s.tipo]), [[5, 'a', 'patrón']]);
  assert.ok(!r.tablaSimbolos.simbolos.some((s) => s.nombre === 'compsa'));
  assert.equal(r.tokens[0].sugerencia, 'compas');
  assert.equal(r.tokens[0].simbolo, undefined);
  assert.equal(r.tokens.find((t) => t.lexema === 'a').simbolo, 5);          // los apuntadores se renumeran
});

test('reservadas mal escritas en cualquier parte del programa', () => {
  const r = analizar('tmpo = 90bpm;\npista p { tocr a; repetri 2 { tocar a; } }\npatron a { C4 1/4 frote; silencoi 1/2; }');
  assert.deepEqual(r.erroresLexicos.map((e) => e.match(/'(\w+)' no es .* '(\w+)'/).slice(1)),
    [['tmpo', 'tempo'], ['tocr', 'tocar'], ['repetri', 'repetir'], ['frote', 'forte'], ['silencoi', 'silencio']]);
  assert.equal(r.erroresSintacticos.length, 5);
  assert.equal(r.tablaSimbolos.usos.length, 2);
  assert.ok(r.arbol.hijos.every((n) => n.tipo !== 'Error'));
});

test('el contexto decide: un nombre parecido a una reservada, donde va un nombre, es válido', () => {
  for (const src of ['pista pista1 { tocar temp; }\npatron temp { C4 1/4; }',
                     'patron compsa { C4 1/4; }\npista p { tocar compsa; }']) {
    const r = analizar(src);
    assert.deepEqual([r.erroresLexicos, r.erroresSintacticos], [[], []], src);
  }
});

test('una palabra que no se parece lo suficiente da el error sintáctico normal, sin sugerencia', () => {
  const r = analizar('fuerte = 4/4;');
  assert.deepEqual(r.erroresLexicos, []);
  assert.equal(r.erroresSintacticos.length, 1);
  assert.doesNotMatch(r.erroresSintacticos[0], /Quisiste/);
});

test('los errores léxicos salen en orden de posición, mezclando símbolos inesperados y reservadas mal escritas', () => {
  const r = analizar('compsa = 4/4; @\ntmpo = 90bpm;');
  assert.deepEqual(r.detallesLexicos.map((d) => [d.linea, d.columna]), [[1, 1], [1, 15], [2, 1]]);
  assert.match(r.erroresLexicos[1], /símbolo inesperado '@'/);
});
