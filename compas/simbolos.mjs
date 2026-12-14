// Uso: node simbolos.mjs [archivo]   (por defecto ejemplos/pieza.compas)
import { readFileSync } from 'node:fs';
import { analizar } from './src/index.js';

const { tablaSimbolos: t, erroresSintacticos } = analizar(readFileSync(process.argv[2] ?? 'ejemplos/pieza.compas', 'utf8'));

const cab = ['#', 'NOMBRE', 'TIPO', 'VALOR', 'ÁMBITO', 'RENGLÓN', 'COLUMNA'];
const filas = t.simbolos.map((s) => [s.numero, s.nombre, s.tipo ?? '(sin declarar)', s.valor ?? '—', s.ambito ?? '—',
  s.renglon, s.columna].map(String));
const ancho = cab.map((h, i) => Math.max(h.length, ...filas.map((f) => f[i].length)));
const linea = (f) => f.map((x, i) => x.padEnd(ancho[i])).join('  ').trimEnd();

console.log(linea(cab));
for (const f of filas) console.log(linea(f));
for (const s of t.simbolos)
  for (const r of s.redeclaraciones) console.log(`REDECLARADO: '${s.nombre}' (${r.tipo}) otra vez en ${r.renglon}:${r.columna}`);
for (const u of t.sinDefinir) console.log(`SIN DEFINIR: tocar ${u.nombre} (${u.renglon}:${u.columna}, ${u.ambito})`);
if (erroresSintacticos.length) console.log(`(hay ${erroresSintacticos.length} errores sintácticos; la tabla es parcial)`);
