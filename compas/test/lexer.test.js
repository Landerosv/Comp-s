import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { tokenizar, T } from '../src/index.js';

// Auxiliar: devuelve [[tipo, lexema], ...] sin el token de fin de archivo.
function pares(texto) {
  return tokenizar(texto).tokens.filter(t => t.tipo !== T.TK_FNA).map(t => [t.tipo, t.lexema]);
}

// ---------- Coincidencia más larga y desempate ----------
test('120bpm es LIT_TEMPO (no LIT_ENTERO + ID)', () => {
  assert.deepEqual(pares('120bpm'), [[T.LIT_TEMPO, '120bpm']]);
});
test('97.5bpm es LIT_TEMPO', () => {
  assert.deepEqual(pares('97.5bpm'), [[T.LIT_TEMPO, '97.5bpm']]);
});
test('1/4 y 4/4 son LIT_FRACCION', () => {
  assert.deepEqual(pares('1/4'), [[T.LIT_FRACCION, '1/4']]);
  assert.deepEqual(pares('4/4'), [[T.LIT_FRACCION, '4/4']]);
});
test('-> es OP_FLECHA (no OP_MENOS + OP_MAYOR)', () => {
  assert.deepEqual(pares('->'), [[T.OP_FLECHA, '->']]);
});
test('tempo es PR_TEMPO; tempo2 es ID', () => {
  assert.deepEqual(pares('tempo'), [[T.PR_TEMPO, 'tempo']]);
  assert.deepEqual(pares('tempo2'), [[T.ID, 'tempo2']]);
});
test('// hola se ignora', () => {
  const r = tokenizar('// hola');
  assert.deepEqual(r.tokens.map(t => t.tipo), [T.TK_FNA]);
  assert.equal(r.errores.length, 0);
});

// ---------- Errores léxicos ----------
const E = T.AUX_ERROR;
const casosError = [
  ['@',        [[E, '@']]],
  ['H4',       [[E, 'H'], [T.LIT_ENTERO, '4']]],
  ['C#',       [[E, 'C'], [E, '#']]],
  ['97.',      [[T.LIT_ENTERO, '97'], [E, '.']]],
  ['97.bpm',   [[T.LIT_ENTERO, '97'], [E, '.'], [T.ID, 'bpm']]],
  ['1/',       [[T.LIT_ENTERO, '1'], [E, '/']]],
  ['007',      [[E, '0'], [E, '0'], [T.LIT_ENTERO, '7']]],
  ['Melodia',  [[E, 'M'], [T.ID, 'elodia']]],
  ['"Intro',   [[E, '"'], [E, 'I'], [T.ID, 'ntro']]],
  ['compás',   [[T.ID, 'comp'], [E, 'á'], [T.ID, 's']]],
];
for (const [entrada, esperado] of casosError) {
  test(`error léxico: ${entrada}`, () => {
    const r = tokenizar(entrada);
    assert.deepEqual(pares(entrada), esperado);
    const nErrores = esperado.filter(([tipo]) => tipo === E).length;
    assert.equal(r.errores.length, nErrores);
  });
}

// ---------- Válidos para el léxico ----------
test('120bmp es LIT_ENTERO + ID', () => {
  assert.deepEqual(pares('120bmp'), [[T.LIT_ENTERO, '120'], [T.ID, 'bmp']]);
});
test('<= es OP_MENOR + OP_ASIGNA', () => {
  assert.deepEqual(pares('<='), [[T.OP_MENOR, '<'], [T.OP_ASIGNA, '=']]);
});

// ---------- Otros literales y operadores ----------
test('notas válidas', () => {
  assert.deepEqual(pares('C4 F#3 Bb2'),
    [[T.LIT_NOTA, 'C4'], [T.LIT_NOTA, 'F#3'], [T.LIT_NOTA, 'Bb2']]);
});
test('cadena válida', () => {
  assert.deepEqual(pares('"Intro"'), [[T.LIT_CADENA, '"Intro"']]);
});
test('operadores y delimitadores simples', () => {
  assert.deepEqual(pares('+ - = < > { } ( ) , ;').map(p => p[0]), [
    T.OP_MAS, T.OP_MENOS, T.OP_ASIGNA, T.OP_MENOR, T.OP_MAYOR,
    T.DEL_LLAVE_ABRE, T.DEL_LLAVE_CIERRA, T.DEL_PAREN_ABRE, T.DEL_PAREN_CIERRA,
    T.DEL_COMA, T.DEL_PUNTO_COMA]);
});
test('todas las palabras reservadas', () => {
  const r = { tempo: T.PR_TEMPO, compas: T.PR_COMPAS, patron: T.PR_PATRON, pista: T.PR_PISTA,
    tocar: T.PR_TOCAR, repetir: T.PR_REPETIR, silencio: T.PR_SILENCIO, forte: T.PR_FORTE,
    medio: T.PR_MEDIO, suave: T.PR_SUAVE };
  for (const [lex, tipo] of Object.entries(r)) assert.deepEqual(pares(lex), [[tipo, lex]]);
});
test('un guion bajo inicial es ID', () => {
  assert.deepEqual(pares('_x coro_2'), [[T.ID, '_x'], [T.ID, 'coro_2']]);
});

// ---------- Valores semánticos ----------
test('campo valor', () => {
  const v = (s) => tokenizar(s).tokens[0].valor;
  assert.equal(v('120'), 120);
  assert.equal(v('97.5bpm'), 97.5);
  assert.deepEqual(v('3/16'), { numerador: 3, denominador: 16 });
  assert.equal(v('"Intro"'), 'Intro');
  assert.equal(v('C4'), null);
});

// ---------- Posiciones ----------
test('línea y columna empiezan en 1; fin es exclusivo', () => {
  const texto = 'tempo = 120bpm;';
  const toks = tokenizar(texto).tokens;
  assert.equal(toks[0].linea, 1);
  assert.equal(toks[0].columna, 1);
  assert.equal(toks[2].columna, 9);
  for (const t of toks) assert.equal(texto.slice(t.inicio, t.fin), t.lexema);
});
test('\\r\\n cuenta como un solo salto de línea', () => {
  const toks = tokenizar('a\r\nb\nc').tokens;
  assert.deepEqual(toks.slice(0, 3).map(t => [t.lexema, t.linea, t.columna]),
    [['a', 1, 1], ['b', 2, 1], ['c', 3, 1]]);
});
test('el comentario no consume el salto de línea', () => {
  const toks = tokenizar('// x\nabc').tokens;
  assert.deepEqual([toks[0].lexema, toks[0].linea, toks[0].columna], ['abc', 2, 1]);
});
test('TK_FNA es el último token', () => {
  const toks = tokenizar('a').tokens;
  assert.equal(toks.at(-1).tipo, T.TK_FNA);
  assert.equal(toks.at(-1).fin, 1);
  assert.deepEqual(tokenizar('').tokens.map(t => t.tipo), [T.TK_FNA]);
});

// ---------- Mensajes de error ----------
test('formato del mensaje de error', () => {
  const r = tokenizar('tempo\n  @');
  assert.deepEqual(r.errores, ["Error léxico (línea 2, columna 3): símbolo inesperado '@'"]);
  assert.equal(r.tokens.filter(t => t.tipo === E).length, 1);
});
test('un emoji es un solo AUX_ERROR y las columnas siguen bien', () => {
  const r = tokenizar('🎵a');
  assert.deepEqual(r.tokens.slice(0, 2).map(t => [t.tipo, t.lexema, t.columna]),
    [[E, '🎵', 1], [T.ID, 'a', 2]]);
  assert.equal(r.errores.length, 1);
});
test('el analizador continúa tras un error', () => {
  assert.deepEqual(pares('@ tempo $ 4'),
    [[E, '@'], [T.PR_TEMPO, 'tempo'], [E, '$'], [T.LIT_ENTERO, '4']]);
});

// ---------- Programa completo ----------
test('el programa de ejemplo completo no produce errores', () => {
  const texto = readFileSync(new URL('../ejemplos/pieza.compas', import.meta.url), 'utf8');
  const r = tokenizar(texto);
  assert.equal(r.errores.length, 0);
  assert.equal(r.tokens.some(t => t.tipo === E), false);
  assert.equal(r.tokens.length, 77);
});
test('el mismo programa con saltos \\r\\n también tokeniza sin errores', () => {
  const texto = readFileSync(new URL('../ejemplos/pieza.compas', import.meta.url), 'utf8').replaceAll('\n', '\r\n');
  const r = tokenizar(texto);
  assert.equal(r.errores.length, 0);
  assert.equal(r.tokens.length, 77);
  assert.equal(r.tokens.at(-1).linea, 24);
});

// ---------- Casos de borde de las rutas de error del autómata ----------
test('una nota sin octava seguida de otro carácter: C 4 → error + entero', () => {
  assert.deepEqual(pares('C 4'), [[E, 'C'], [T.LIT_ENTERO, '4']]);
});
test('un decimal sin bpm: 97.5x → entero, error en el punto, entero, ID', () => {
  assert.deepEqual(pares('97.5x'), [[T.LIT_ENTERO, '97'], [E, '.'], [T.LIT_ENTERO, '5'], [T.ID, 'x']]);
});
test('bpm incompleto: 120bp → entero + ID', () => {
  assert.deepEqual(pares('120bp'), [[T.LIT_ENTERO, '120'], [T.ID, 'bp']]);
  assert.deepEqual(pares('97.5bp '), [[T.LIT_ENTERO, '97'], [E, '.'], [T.LIT_ENTERO, '5'], [T.ID, 'bp']]);
});

test('cada tipo de token tiene su acción (columna Acción de la tabla de tokens)', async () => {
  const { T, ACCION } = await import('../src/index.js');
  for (const tipo of Object.values(T)) assert.ok(ACCION[tipo], `falta la acción de ${tipo}`);
  assert.equal(ACCION.PR_TEMPO, 'Guardar en la tabla de símbolos y devolver PR_TEMPO');
  assert.equal(ACCION.LIT_TEMPO, 'Guardar en la tabla de símbolos y devolver LIT_TEMPO con su valor');
  assert.equal(ACCION.AUX_COMENTARIO, 'Ignorar');
});
