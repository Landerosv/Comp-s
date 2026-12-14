import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { analizar } from '../src/index.js';
import { GRAMATICA } from '../src/gramatica.js';
import { analizarGramatica, EPS } from '../src/ll1.js';
import { fronteraDerivacion, PROFUNDIDAD_MAXIMA } from '../src/derivacion.js';

const G = analizarGramatica(GRAMATICA);
const pieza = readFileSync(new URL('../ejemplos/pieza.compas', import.meta.url), 'utf8');
const esNoTerminal = (s) => G.noTerminales.includes(s);

// Recorre el árbol sin recursión.
function nodos(raiz) {
  const todos = [], pila = [raiz];
  while (pila.length) { const n = pila.pop(); todos.push(n); pila.push(...n.hijos); }
  return todos;
}

// Las dos propiedades que definen un árbol de derivación:
//   1. cada nodo interior es un no terminal y sus hijos son exactamente el lado derecho de una producción;
//   2. sus hojas, de izquierda a derecha, son los tokens del programa (la oración derivada).
function verificarDerivacion(r, texto) {
  const d = r.derivacion;
  assert.equal(d.arbol.tipo, GRAMATICA.inicio);
  for (const n of nodos(d.arbol)) {
    if (n.clase !== 'nt') { assert.equal(n.hijos.length, 0); continue; }
    assert.ok(esNoTerminal(n.tipo), n.tipo);
    const p = G.producciones[n.atributos.produccion - 1];
    assert.equal(p.izq, n.tipo);
    const hijos = n.hijos.map((h) => h.tipo);
    assert.deepEqual(hijos, p.der.length ? p.der : [EPS], `${n.tipo} → ${hijos.join(' ')}`);
  }
  const hojas = fronteraDerivacion(d.arbol);
  const tokens = r.tokens.filter((t) => t.tipo !== 'AUX_ERROR' && t.tipo !== 'TK_FNA');
  assert.deepEqual(hojas.map((h) => [h.tipo, h.atributos.lexema]), tokens.map((t) => [t.tipo, t.lexema]));
  for (const h of hojas) assert.equal(texto.slice(h.inicio, h.fin), h.atributos.lexema);
}

test('pieza de ejemplo: árbol de derivación completo y correcto', () => {
  const r = analizar(pieza);
  assert.equal(r.derivacion.completo, true);
  assert.equal(r.derivacion.producciones, 73);
  verificarDerivacion(r, pieza);
});

test('un programa que usa las 35 producciones', () => {
  const programa = `
    tempo = 100bpm; compas = 3/4;
    patron a { C4 1/4, silencio 1/4, E4 1/2 forte; silencio 1/2; suave < forte; forte > medio; }
    patron b { }
    pista p "Titulo" { tocar a; tocar a + 2; tocar a - 1; repetir 2 { tocar b; } tempo = 90bpm; tempo = 90bpm -> 80bpm; }
    pista q { }`;
  const r = analizar(programa);
  assert.equal(r.derivacion.completo, true);
  verificarDerivacion(r, programa);
  const usadas = new Set(nodos(r.derivacion.arbol).filter((n) => n.clase === 'nt').map((n) => n.atributos.produccion));
  assert.equal(usadas.size, 35);
});

test('forma exacta de una derivación pequeña (derivación por la izquierda)', () => {
  const r = analizar('tempo = 120bpm;');
  const forma = (n) => (n.hijos.length ? `${n.tipo}(${n.hijos.map(forma).join(' ')})` : n.atributos.lexema ?? n.tipo);
  assert.equal(forma(r.derivacion.arbol),
    'Programa(Declaraciones(Declaracion(tempo = 120bpm ;) Declaraciones(ε)))');
  assert.deepEqual(nodos(r.derivacion.arbol).filter((n) => n.clase === 'nt').map((n) => n.atributos.regla).sort(),
    ['Declaracion → PR_TEMPO OP_ASIGNA LIT_TEMPO DEL_PUNTO_COMA', 'Declaraciones → Declaracion Declaraciones',
     'Declaraciones → ε', 'Programa → Declaraciones']);
});

test('programa vacío: Programa → Declaraciones → ε', () => {
  const r = analizar('');
  assert.equal(r.derivacion.completo, true);
  assert.deepEqual(r.derivacion.arbol.hijos[0].hijos.map((h) => h.tipo), [EPS]);
});

test('con un error sintáctico llega hasta el error y lo demás queda sin derivar', () => {
  const r = analizar('tempo = ;\ncompas = 4/4;');
  assert.equal(r.derivacion.completo, false);
  const pendientes = nodos(r.derivacion.arbol).filter((n) => n.clase === 'pendiente').map((n) => n.tipo);
  assert.deepEqual(pendientes.sort(), ['DEL_PUNTO_COMA', 'Declaraciones', 'LIT_TEMPO']);
  assert.deepEqual(fronteraDerivacion(r.derivacion.arbol).map((h) => h.atributos.lexema), ['tempo', '=']);
});

test('una reservada mal escrita y corregida no corta la derivación', () => {
  const r = analizar('compsa = 4/4;');
  assert.equal(r.erroresSintacticos.length, 1);
  assert.equal(r.derivacion.completo, true);
  const hoja = fronteraDerivacion(r.derivacion.arbol)[0];
  assert.deepEqual([hoja.tipo, hoja.atributos.lexema], ['PR_COMPAS', 'compsa']);
});

test('los errores léxicos (AUX_ERROR) no forman parte de la derivación', () => {
  const texto = 'tempo = @ 120bpm;';
  const r = analizar(texto);
  assert.equal(r.derivacion.completo, true);
  verificarDerivacion(r, texto);
});

test('500 programas generados al azar desde la gramática: siempre un árbol de derivación válido', () => {
  let semilla = 4242;
  const rng = () => ((semilla = (semilla * 1103515245 + 12345) % 2147483648) / 2147483648);
  const LEX = { PR_TEMPO: 'tempo', PR_COMPAS: 'compas', PR_PATRON: 'patron', PR_PISTA: 'pista', PR_TOCAR: 'tocar',
    PR_REPETIR: 'repetir', PR_SILENCIO: 'silencio', PR_FORTE: 'forte', PR_MEDIO: 'medio', PR_SUAVE: 'suave',
    ID: 'x', LIT_NOTA: 'C4', LIT_FRACCION: '1/4', LIT_TEMPO: '120bpm', LIT_ENTERO: '2', LIT_CADENA: '"t"',
    OP_FLECHA: '->', OP_MAS: '+', OP_MENOS: '-', OP_ASIGNA: '=', OP_MENOR: '<', OP_MAYOR: '>',
    DEL_LLAVE_ABRE: '{', DEL_LLAVE_CIERRA: '}', DEL_COMA: ',', DEL_PUNTO_COMA: ';' };
  for (let k = 0; k < 500; k++) {
    const salida = [];
    const max = 3 + (k % 6);
    (function expandir(A, prof) {
      const alts = GRAMATICA.reglas[A];
      const alt = prof > max ? alts.reduce((a, b) => (b.length < a.length ? b : a)) : alts[Math.floor(rng() * alts.length)];
      for (const s of alt) { if (Object.hasOwn(GRAMATICA.reglas, s)) expandir(s, prof + 1); else salida.push(LEX[s]); }
    })(GRAMATICA.inicio, 0);
    const texto = salida.join(' ');
    const r = analizar(texto);
    assert.equal(r.derivacion.completo, true, texto);
    verificarDerivacion(r, texto);
  }
});

test('un programa enorme no revienta: más allá de la profundidad máxima no se construye', () => {
  const r = analizar('patron a { C4 1/4; }\n'.repeat(PROFUNDIDAD_MAXIMA + 200));
  assert.deepEqual([r.derivacion.arbol, r.derivacion.demasiado], [null, true]);
  assert.equal(r.erroresSintacticos.length, 0);                 // el resto del análisis no se ve afectado
  const chico = analizar('patron a { C4 1/4; }\n'.repeat(500));
  assert.equal(chico.derivacion.completo, true);
});
