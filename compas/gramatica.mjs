// Genera docs/gramatica.md DIRECTAMENTE desde src/gramatica.js:
// producciones, FIRST/FOLLOW, tabla predictiva M[A,a], verificación LL(1) y un AFD sintáctico por regla.
// Uso: node gramatica.mjs   (falla si la gramática no es LL(1))
import { writeFileSync } from 'node:fs';
import { GRAMATICA } from './src/gramatica.js';
import { analizarGramatica, EPS } from './src/ll1.js';
import { T } from './src/tokens.js';
import { SOLO_TOPE } from './src/parser.js';

const r = analizarGramatica(GRAMATICA, { terminalesValidos: new Set(Object.values(T)) });
if (!r.esLL1) {
  for (const c of r.conflictos) console.error(`Conflicto LL(1) en M[${c.noTerminal}, ${c.terminal}]: P${c.producciones.join(', P')}`);
  process.exit(1);
}
const { fin } = GRAMATICA;
const nombre = (s) => (s === fin ? '$' : s);                       // $ = TK_FNA
const orden = (set) => [...set].sort((a, b) => (a === EPS ? -1 : b === EPS ? 1 :
  r.terminales.indexOf(a) - r.terminales.indexOf(b)));
const conjunto = (set) => '`{' + orden(set).map(nombre).join(', ') + '}`';
const texto = (p) => `${p.izq} → ${p.der.length ? p.der.join(' ') : EPS}`;

let md = '# Gramática de Compás\n\n';
md += 'Generada automáticamente desde `src/gramatica.js` (`node gramatica.mjs`). `$` es el marcador de fin de entrada (el token `TK_FNA`).\n\n';

// ---- 1. Producciones ----
md += '## 1. Producciones (BNF)\n\nLos terminales son los tipos de token del lexer. Las listas usan recursión a la derecha porque LL(1) no admite recursión izquierda.\n\n```\n';
for (const p of r.producciones) md += `P${String(p.n).padEnd(2)} ${texto(p)}\n`;
md += '```\n\n';
const SIMBOLO = { OP_FLECHA: '->', OP_MAS: '+', OP_MENOS: '-', OP_ASIGNA: '=', OP_MENOR: '<', OP_MAYOR: '>',
  DEL_LLAVE_ABRE: '{', DEL_LLAVE_CIERRA: '}', DEL_COMA: ',', DEL_PUNTO_COMA: ';' };
md += '| Token | Ejemplo |\n|---|---|\n';
const EJEMPLO = { ID: 'melodia', LIT_NOTA: 'C#5', LIT_FRACCION: '1/4', LIT_TEMPO: '120bpm', LIT_ENTERO: '4', LIT_CADENA: '"Intro"' };
for (const t of r.terminales) {
  if (t === fin) continue;
  const ej = SIMBOLO[t] ?? EJEMPLO[t] ?? t.slice(3).toLowerCase();   // PR_TEMPO -> tempo
  md += `| \`${t}\` | \`${ej}\` |\n`;
}
const sinUsar = Object.values(T).filter((t) => !t.startsWith('AUX_') && !r.terminales.includes(t));
md += `\nTokens del lexer que la gramática **no usa**: ${sinUsar.length ? sinUsar.map((t) => `\`${t}\``).join(', ') : 'ninguno'}. `;
md += 'Si aparecen en un programa, el sintáctico los reporta como símbolo inesperado.\n\n';

// ---- 2. FIRST y FOLLOW ----
md += '## 2. Anulables, FIRST y FOLLOW\n\n| No terminal | Anulable | FIRST | FOLLOW |\n|---|---|---|---|\n';
for (const A of r.noTerminales)
  md += `| ${A} | ${r.anulables.has(A) ? 'sí' : 'no'} | ${conjunto(r.FIRST.get(A))} | ${conjunto(r.FOLLOW.get(A))} |\n`;

// ---- 3. Tabla predictiva ----
md += '\n## 3. Tabla predictiva M[A, a]\n\nCada celda es el número de la producción (P#) que se aplica; `—` es error sintáctico.\n\n';
md += '| | ' + r.terminales.map((t) => `\`${nombre(t)}\``).join(' | ') + ' |\n';
md += '|---|' + r.terminales.map(() => '---').join('|') + '|\n';
for (const A of r.noTerminales)
  md += `| **${A}** | ` + r.terminales.map((t) => { const ns = r.tabla.get(A).get(t); return ns ? `P${ns[0]}` : '—'; }).join(' | ') + ' |\n';
md += `\n**Verificación LL(1): ${r.conflictos.length === 0 ? 'sin conflictos' : 'CONFLICTOS'}** (ninguna celda tiene más de una producción).\n`;
if (r.inalcanzables.length) md += `\nAdvertencia: no terminales inalcanzables: ${r.inalcanzables.join(', ')}.\n`;

// ---- 4. AFD sintáctico por regla (autómata de prefijos de sus alternativas) ----
md += '\n## 4. AFD sintáctico de cada regla\n\n';
md += 'Un autómata por no terminal: cada alternativa es un camino, las alternativas que comparten prefijo comparten estados. ';
md += 'Una arista con `«Nombre»` significa "ejecutar el AFD de esa regla" (llamada); una arista con un token consume ese token. ';
md += 'Doble círculo = se puede terminar la regla ahí. Si el estado inicial es doble, la regla acepta ε.\n';
for (const A of r.noTerminales) {
  const raiz = { id: 0, sig: new Map(), acepta: false };
  let n = 1;
  for (const alt of GRAMATICA.reglas[A]) {
    let nodo = raiz;
    for (const s of alt) {
      if (!nodo.sig.has(s)) nodo.sig.set(s, { id: n++, sig: new Map(), acepta: false });
      nodo = nodo.sig.get(s);
    }
    nodo.acepta = true;
  }
  const nodos = []; const aristas = [];
  (function recorrer(x) {
    nodos.push(x);
    for (const [s, h] of x.sig) { aristas.push(`  q${x.id} -->|"${r.noTerminales.includes(s) ? `«${s}»` : s}"| q${h.id}`); recorrer(h); }
  })(raiz);
  md += `\n### ${A}\n\n\`\`\`mermaid\nflowchart LR\n  inicio(( )) --> q0\n`;
  for (const x of nodos) md += x.acepta ? `  q${x.id}(((q${x.id})))\n` : `  q${x.id}((q${x.id}))\n`;
  md += aristas.join('\n') + '\n```\n';
}

// ---- 5. Recuperación de errores ----
md += '\n## 5. Recuperación de errores (modo pánico)\n\n';
md += 'Cuando una sentencia falla, el parser registra el error, **descarta tokens hasta un punto de sincronización** y sigue con la siguiente sentencia, ';
md += 'para reportar varios errores en una sola pasada. En el árbol, lo descartado queda como un nodo `Error`.\n\n';
md += '| Dónde falló | Se descartan tokens hasta... |\n|---|---|\n';
md += '| Dentro de un patrón, pista o `repetir` | el `;` que termina la sentencia (se consume), o el `}` que cierra el bloque (no se consume). Los bloques `{ ... }` anidados se saltan completos. |\n';
md += '| En el nivel superior | un `;`, un bloque `{ ... }` completo, o el inicio de la siguiente declaración (`tempo`, `compas`, `patron`, `pista`). |\n\n';
md += `Tokens que **solo** pueden iniciar una declaración de nivel superior: ${[...SOLO_TOPE].map((t) => `\`${t}\``).join(', ')}. `;
md += 'Se calculan como FIRST(Declaracion) − FIRST(InstrPatron) − FIRST(InstrPista). Si aparecen dentro de un bloque, el parser concluye que faltó un `}` y cierra el bloque ahí.\n\n';
md += 'Para no generar errores en cascada: (1) los `AUX_ERROR` del lexer no llegan al parser, (2) un error en la misma posición que el anterior se considera eco y no se vuelve a reportar.\n';
writeFileSync('docs/gramatica.md', md);
console.log(`docs/gramatica.md escrito: ${r.producciones.length} producciones, ${r.noTerminales.length} no terminales, LL(1) sin conflictos.`);
