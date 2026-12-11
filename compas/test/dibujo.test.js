import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { analizar } from '../src/index.js';
import { distribuirArbol, resumenNodo, familiaNodo, contarNodos, contarVisibles, CAJA } from '../src/dibujo.js';

const pieza = readFileSync(new URL('../ejemplos/pieza.compas', import.meta.url), 'utf8');
const dib = (txt, col) => distribuirArbol(analizar(txt).arbol, col);
const solapan = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

test('hay un cuadro por nodo y una línea por cada nodo que no es la raíz', () => {
  const r = analizar(pieza);
  const d = distribuirArbol(r.arbol);
  assert.equal(d.nodos.length, contarNodos(r.arbol));
  assert.equal(d.aristas.length, d.nodos.length - 1);
});

test('la raíz está arriba y centrada entre sus hijos; los hijos quedan un nivel más abajo', () => {
  const d = dib(pieza);
  const raiz = d.nodos[0];
  assert.equal(raiz.y, 0);
  const hijos = d.aristas.filter((e) => e.de === raiz).map((e) => e.a);
  assert.equal(hijos.length, 5);
  assert.ok(hijos.every((h) => h.y === CAJA.alto + CAJA.nivel));
  const centro = (c) => c.x + c.w / 2;
  assert.ok(Math.abs(centro(raiz) - (centro(hijos[0]) + centro(hijos.at(-1))) / 2) < 1e-6);
});

test('ningún cuadro se solapa con otro y todo cabe en el ancho y alto devueltos', () => {
  const d = dib(pieza);
  for (let i = 0; i < d.nodos.length; i++) {
    const a = d.nodos[i];
    assert.ok(a.x >= -1e-9 && a.x + a.w <= d.ancho + 1e-9);
    assert.ok(a.y + a.h <= d.alto + 1e-9);
    for (let j = i + 1; j < d.nodos.length; j++) assert.equal(solapan(a, d.nodos[j]), false);
  }
});

test('el orden de izquierda a derecha respeta el orden del programa', () => {
  const d = dib(pieza);
  const notasMelodia = d.nodos.filter((c) => c.nodo.tipo === 'Nota').slice(0, 4).map((c) => c.x);
  assert.deepEqual(notasMelodia, [...notasMelodia].sort((a, b) => a - b));
});

test('colapsar un nodo oculta a sus descendientes y lo marca', () => {
  const completo = dib(pieza);
  const d = dib(pieza, new Set(['2']));            // el patrón melodia (tercer hijo de Programa)
  const mel = d.nodos.find((c) => c.ruta === '2');
  assert.equal(mel.colapsado, true);
  assert.equal(mel.ocultos, 5);
  assert.equal(d.nodos.length, completo.nodos.length - 5);
  assert.equal(d.aristas.length, d.nodos.length - 1);
});

test('las rutas identifican a cada nodo', () => {
  const d = dib(pieza);
  assert.equal(d.nodos[0].ruta, '');
  assert.equal(d.nodos.find((c) => c.ruta === '4.0.0').nodo.tipo, 'Tocar');   // pista → repetir → tocar
});

test('resumen y familia de cada tipo de nodo', () => {
  const r = analizar(pieza).arbol;
  const por = (tipo) => { const f = (n) => (n.tipo === tipo ? n : n.hijos.map(f).find(Boolean)); return f(r); };
  assert.equal(resumenNodo(r), '5 declaraciones');
  assert.equal(resumenNodo(por('DeclTempo')), '120 bpm');
  assert.equal(resumenNodo(por('DeclCompas')), '4/4');
  assert.equal(resumenNodo(por('Patron')), 'melodia');
  assert.equal(resumenNodo(por('Pista')), 'piano "Intro"');
  assert.equal(resumenNodo(por('Nota')), 'C4 1/4');
  assert.equal(resumenNodo(por('Silencio')), '1/2');
  assert.equal(resumenNodo(por('CambioDinamica')), 'suave < forte');
  assert.equal(resumenNodo(por('Repetir')), '×4');
  assert.equal(resumenNodo(por('CambioTempo')), '120 → 97.5');
  assert.equal(resumenNodo({ tipo: 'Tocar', atributos: { patron: 'a', transposicion: 2 }, hijos: [] }), 'a +2');
  assert.equal(resumenNodo({ tipo: 'Tocar', atributos: { patron: 'a', transposicion: -3 }, hijos: [] }), 'a -3');
  assert.equal(resumenNodo({ tipo: 'Tocar', atributos: { patron: 'a', transposicion: null }, hijos: [] }), 'a');
  assert.equal(resumenNodo({ tipo: 'Pista', atributos: { nombre: 'p', titulo: null }, hijos: [] }), 'p');
  assert.equal(resumenNodo({ tipo: 'Nota', atributos: { nota: 'C4', duracion: { numerador: 1, denominador: 4 }, dinamica: 'forte' }, hijos: [] }), 'C4 1/4 forte');
  assert.equal(resumenNodo({ tipo: 'CambioDinamica', atributos: { desde: 'forte', hasta: 'suave', tipo: 'decrescendo' }, hijos: [] }), 'forte > suave');
  assert.equal(resumenNodo({ tipo: 'Raro', atributos: {}, hijos: [] }), '');
  assert.deepEqual(['Error', 'Programa', 'Patron', 'Pista', 'DeclTempo', 'DeclCompas', 'Nota'].map(familiaNodo),
    ['error', 'programa', 'patron', 'pista', 'decl', 'decl', 'evento']);
});

test('nodos Error se dibujan con su mensaje sin el prefijo', () => {
  const d = dib('patron a { C4 silencio 1/2; D4 1/4; }');
  const e = d.nodos.find((c) => c.familia === 'error');
  assert.ok(e);
  assert.equal(e.l2.startsWith('Error'), false);
  assert.ok(e.l2.length <= CAJA.maxResumen);
});

test('árbol de un solo nodo (archivo vacío) y árbol profundo funcionan', () => {
  const v = dib('');
  assert.equal(v.nodos.length, 1);
  assert.equal(v.aristas.length, 0);
  const n = 150;
  const hondo = dib('pista p { ' + 'repetir 2 { '.repeat(n) + 'tocar a; ' + '} '.repeat(n) + '}');
  assert.equal(hondo.nodos.length, n + 3);
  assert.equal(hondo.alto, (n + 2) * (CAJA.alto + CAJA.nivel) + CAJA.alto);
});

test('contarVisibles coincide con los cuadros que realmente se dibujan', () => {
  const arbol = analizar(pieza).arbol;
  for (const col of [new Set(), new Set(['2']), new Set(['2', '3', '4']), new Set(['', '2']), new Set(['4.0'])]) {
    assert.equal(contarVisibles(arbol, col), distribuirArbol(arbol, col).nodos.length);
  }
  assert.equal(contarVisibles(arbol), contarNodos(arbol));
});
