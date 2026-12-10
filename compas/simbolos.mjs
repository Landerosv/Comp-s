// Uso: node simbolos.mjs [archivo]   (por defecto ejemplos/pieza.compas)
import { readFileSync } from 'node:fs';
import { analizar, describirSimbolo } from './src/index.js';

const { tablaSimbolos: t, erroresSintacticos } = analizar(readFileSync(process.argv[2] ?? 'ejemplos/pieza.compas', 'utf8'));
const usos = (s) => s.referencias.map((r) => `${r.linea}:${r.columna}${r.repeticiones > 1 ? ' ×' + r.repeticiones : ''}`).join(', ') || '—';
console.log('NOMBRE'.padEnd(10), 'CATEGORÍA'.padEnd(10), 'DECLARADO'.padEnd(10), 'DETALLE'.padEnd(46), 'USOS');
for (const s of t.simbolos) {
  const decl = s.declaraciones.map((d) => `${d.linea}:${d.columna}`).join(',');
  console.log(s.nombre.padEnd(10), s.categoria.padEnd(10), decl.padEnd(10), describirSimbolo(s).padEnd(46), usos(s));
}
for (const u of t.sinDefinir) console.log(`SIN DEFINIR: tocar ${u.nombre} (${u.linea}:${u.columna})`);
if (erroresSintacticos.length) console.log(`(hay ${erroresSintacticos.length} errores sintácticos; la tabla es parcial)`);
