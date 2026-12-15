// Imprime la tabla de símbolos: cada lexema que reconoce el léxico, en orden.
// Uso: node simbolos.mjs [archivo]   (por defecto ejemplos/pieza.compas)
import { readFileSync } from 'node:fs';
import { analizar, filasSimbolos } from './src/index.js';

const { tokens, erroresLexicos } = analizar(readFileSync(process.argv[2] ?? 'ejemplos/pieza.compas', 'utf8'));

const valor = (v) => v === null ? '—' : typeof v === 'object' ? `${v.numerador}/${v.denominador}` : String(v);
const cab = ['#', 'TOKEN', 'LEXEMA', 'VALOR', 'RENGLÓN', 'COLUMNA'];
const filas = filasSimbolos(tokens).map((f) =>
  [f.numero, f.token, f.lexema || '—', valor(f.valor), f.renglon, f.columna].map(String));
const ancho = cab.map((h, i) => Math.max(h.length, ...filas.map((f) => f[i].length)));
const linea = (f) => f.map((x, i) => x.padEnd(ancho[i])).join('  ').trimEnd();

console.log(linea(cab));
for (const f of filas) console.log(linea(f));
if (erroresLexicos.length) console.log(`(${erroresLexicos.length} errores léxicos no entran a la tabla)`);
