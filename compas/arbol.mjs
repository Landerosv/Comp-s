// Uso: node arbol.mjs [archivo]   (por defecto ejemplos/pieza.compas)
import { readFileSync } from 'node:fs';
import { analizar, arbolATexto } from './src/index.js';
const r = analizar(readFileSync(process.argv[2] ?? 'ejemplos/pieza.compas', 'utf8'));
r.erroresLexicos.forEach((e) => console.log(e));
r.erroresSintacticos.forEach((e) => console.log(e));
if (r.arbol) console.log(arbolATexto(r.arbol));
