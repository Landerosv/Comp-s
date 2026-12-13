// Uso: node demo.mjs [archivo]   (por defecto ejemplos/pieza.compas)
import { readFileSync } from 'node:fs';
import { tokenizar, ACCION } from './src/index.js';
const texto = readFileSync(process.argv[2] ?? 'ejemplos/pieza.compas', 'utf8');
const { tokens, errores } = tokenizar(texto);
for (const t of tokens)
  console.log(`${String(t.linea).padStart(2)}:${String(t.columna).padEnd(3)} ${t.tipo.padEnd(17)} ${JSON.stringify(t.lexema).padEnd(12)} ${ACCION[t.tipo]}`);
console.log(`\n${tokens.length} tokens, ${errores.length} errores`);
errores.forEach(e => console.log(e));
