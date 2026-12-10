// Genera la tabla de transición y el diagrama Mermaid DIRECTAMENTE desde src/automata.js,
// con la numeración q0..q20 del AFD 9 (combinado) del equipo.
// Uso: node tabla.mjs   ->  escribe docs/tabla_transicion.md
import { writeFileSync } from 'node:fs';
import { E, ACEPTACION, transicion } from './src/automata.js';

// Estado del código -> número q del diagrama. Los 10 símbolos simples son q20.
const Q = {
  INICIO: 0, ID: 1, NOTA_L: 2, NOTA_ALT: 3, NOTA_FIN: 4, ENTERO: 5, FRAC_SL: 6, FRAC_DEN: 7,
  TEMPO_PT: 8, TEMPO_DEC: 9, TEMPO_B: 10, TEMPO_P: 11, TEMPO_FIN: 12, CAD: 13, CAD_FIN: 14,
  MENOS: 15, FLECHA: 16, BARRA: 17, COMENT: 18, ESPACIO: 19,
  OP_MAS: 20, OP_ASIGNA: 20, OP_MENOR: 20, OP_MAYOR: 20, DEL_LLAVE_ABRE: 20, DEL_LLAVE_CIERRA: 20,
  DEL_PAREN_ABRE: 20, DEL_PAREN_CIERRA: 20, DEL_COMA: 20, DEL_PUNTO_COMA: 20,
};
const ESTADO_DE_Q = Object.fromEntries(Object.entries(Q).reverse().map(([e, q]) => [q, e])); // representante
const ETIQUETA = { 1: 'ID / PR', 4: 'LIT_NOTA', 5: 'LIT_ENTERO', 7: 'LIT_FRACCION', 12: 'LIT_TEMPO',
  14: 'LIT_CADENA', 15: 'OP_MENOS', 16: 'OP_FLECHA', 18: 'AUX_COMENTARIO', 19: 'AUX_ESPACIO',
  20: 'OP / DEL (1 car.)' };

const rango = (a, b) => { const r = []; for (let c = a.charCodeAt(0); c <= b.charCodeAt(0); c++) r.push(String.fromCharCode(c)); return r; };
// Columnas = clases de entrada que NUNCA se separan en ningún estado.
const COLUMNAS = [
  ['b', ['b']], ['p', ['p']], ['m', ['m']],
  ['otra a-z, _', [...rango('a', 'z').filter(c => !'bpm'.includes(c)), '_']],
  ['A-G', rango('A', 'G')], ['H-Z', rango('H', 'Z')],
  ['0', ['0']], ['1-9', rango('1', '9')],
  ['#', ['#']], ['.', ['.']], ['/', ['/']], ['"', ['"']], ['-', ['-']], ['>', ['>']],
  ['espacio, \\t, \\r', [' ', '\t', '\r']], ['\\n', ['\n']],
  ['+ = < { } ( ) , ;', ['+', '=', '<', '{', '}', '(', ')', ',', ';']],
  ['otro', ['@', '$', 'á', 'ñ', '🎵', '%', '!', '&', '*', '?', ':', '\\', '`', "'", '^', '~', '[', ']', '|']],
];

// ---- 1. Calcular δ sobre las clases y verificar que cada clase es homogénea ----
const NQ = 21;
const delta = Array.from({ length: NQ }, () => Array(COLUMNAS.length).fill(null));
for (let q = 0; q < NQ; q++) {
  COLUMNAS.forEach(([nombre, chars], j) => {
    const destinos = new Set(chars.map(c => {
      const s = transicion(ESTADO_DE_Q[q], c);
      return s === undefined ? null : Q[s];
    }));
    if (destinos.size !== 1) throw new Error(`Clase "${nombre}" no es homogénea en q${q}: ${[...destinos]}`);
    delta[q][j] = [...destinos][0];
  });
}
// Verificar los estados finales contra ACEPTACION del código.
for (let q = 0; q < NQ; q++) {
  const finalEnCodigo = ACEPTACION.has(ESTADO_DE_Q[q]);
  if (finalEnCodigo !== (q in ETIQUETA)) throw new Error(`Inconsistencia de estados finales en q${q}`);
}

// ---- 2. Tabla en Markdown ----
const esc = (s) => s.replaceAll('|', '\\|');
let md = '# AFD combinado de Compás: tabla de transición\n\n';
md += 'Generada automáticamente desde `src/automata.js` (`node tabla.mjs`). Numeración q0 a q20 del AFD 9.\n';
md += 'Una celda con `—` significa que no hay transición: el autómata se detiene (estado de error implícito, no dibujado).\n\n';
md += '| Estado | Acepta | ' + COLUMNAS.map(c => esc(c[0])).join(' | ') + ' |\n';
md += '|---|---|' + COLUMNAS.map(() => '---').join('|') + '|\n';
for (let q = 0; q < NQ; q++) {
  const nombre = (q === 0 ? '→ q0' : `q${q}`);
  md += `| ${nombre} | ${ETIQUETA[q] ?? ''} | ` + delta[q].map(d => d === null ? '—' : `q${d}`).join(' | ') + ' |\n';
}

// ---- 3. Diagrama Mermaid generado desde la misma δ ----
const mostrar = (c) => ({ ' ': 'espacio', '\t': '\\t', '\r': '\\r', '\n': '\\n' }[c] ?? c);
function etiquetaDeChars(chars) {
  const orden = [...chars].sort((a, b) => a.codePointAt(0) - b.codePointAt(0));
  const partes = []; let i = 0;
  const alnum = (c) => /[0-9a-zA-Z]/.test(c);   // solo para dar formato a la etiqueta del diagrama
  while (i < orden.length) {
    let j = i;
    while (j + 1 < orden.length && alnum(orden[j]) && alnum(orden[j + 1]) &&
           orden[j + 1].codePointAt(0) === orden[j].codePointAt(0) + 1) j++;
    partes.push(j - i >= 2 ? `${orden[i]}-${orden[j]}` : orden.slice(i, j + 1).map(mostrar).join(', '));
    i = j + 1;
  }
  return partes.join(', ');
}
const OVERRIDE = { '13>13': 'cualquiera menos " y \\n', '18>18': 'cualquiera menos \\n' };
const aristas = new Map();
for (let q = 0; q < NQ; q++) COLUMNAS.forEach(([nombre, chars], j) => {
  const d = delta[q][j]; if (d === null) return;
  const k = `${q}>${d}`; const a = aristas.get(k) ?? { chars: [], otro: false };
  if (nombre === 'otro') a.otro = true; else a.chars.push(...chars);
  aristas.set(k, a);
});
const ent = (s) => s.replaceAll('"', '#quot;').replaceAll('<', '#lt;').replaceAll('>', '#gt;');
let mm = 'flowchart LR\n  inicio(( )) --> q0\n  q0((q0))\n';
for (let q = 1; q < NQ; q++)
  mm += q in ETIQUETA ? `  q${q}(((q${q}<br/>${ETIQUETA[q]})))\n` : `  q${q}((q${q}))\n`;
for (const [k, a] of aristas) {
  const [f, t] = k.split('>');
  const lab = a.otro ? OVERRIDE[k] : etiquetaDeChars(a.chars);
  if (lab === undefined) throw new Error(`Falta etiqueta manual para la arista ${k}`);
  mm += `  q${f} -->|"${ent(lab)}"| q${t}\n`;
}
md += '\n## Diagrama (Mermaid)\n\nPégalo en https://mermaid.live o en cualquier visor de Mermaid. Doble círculo = estado de aceptación.\n\n```mermaid\n' + mm + '```\n';
md += '\n## Nota sobre q20\n\nEn el diagrama los 10 símbolos de un carácter llevan a un solo estado q20. En el código cada símbolo tiene su propio estado final (para saber qué token emitir sin volver a mirar el lexema). Ambos reconocen el mismo lenguaje; es solo una abreviatura del dibujo.\n';
writeFileSync('docs/tabla_transicion.md', md);
console.log(md.split('## Diagrama')[0]);
