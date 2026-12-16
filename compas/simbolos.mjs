// Imprime la tabla de símbolos que crea el léxico (la que recorre el sintáctico).
// Uso: node simbolos.mjs [archivo]   (por defecto ejemplos/pieza.compas)
import { readFileSync } from 'node:fs';
import { tokenizar } from './src/index.js';

const { tablaSimbolos, errores } = tokenizar(readFileSync(process.argv[2] ?? 'ejemplos/pieza.compas', 'utf8'));

const valor = (v) => v === null ? '—' : typeof v === 'object' ? `${v.numerador}/${v.denominador}` : String(v);
const cab = ['#', 'TOKEN', 'LEXEMA', 'VALOR', 'RENGLÓN', 'COLUMNA'];
const filas = tablaSimbolos.filas.map((f) =>
  [f.numero, f.tipo, f.lexema, valor(f.valor), f.linea, f.columna].map(String));
const ancho = cab.map((h, i) => Math.max(h.length, ...filas.map((f) => f[i].length)));
const linea = (f) => f.map((x, i) => x.padEnd(ancho[i])).join('  ').trimEnd();

console.log(linea(cab));
for (const f of filas) console.log(linea(f));
if (errores.length) console.log(`(${errores.length} errores léxicos no entran a la tabla)`);
