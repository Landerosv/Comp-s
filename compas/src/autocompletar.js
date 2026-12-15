// Autocompletado del editor (como el de VS Code): qué sugerir para la palabra que está bajo el cursor.
//
//
// Contexto (mirando el token anterior a la palabra):
//   - después de `tocar`          -> los patrones declarados (del árbol sintáctico)
//   - después de `patron`/`pista` -> nada: ahí el usuario está inventando un nombre
//   - en cualquier otro lugar     -> las palabras reservadas
// Además, si la palabra es una reservada mal escrita (compsa), la primera opción es la corrección.
// Dentro de un comentario o una cadena no se sugiere nada.
import { RESERVADAS } from './tokens.js';
import { reservadaParecida } from './sugerencias.js';

const USO = {
  tempo: 'tempo = 120bpm;', compas: 'compas = 4/4;', patron: 'patron nombre { … }', pista: 'pista nombre "título" { … }',
  tocar: 'tocar patrón;', repetir: 'repetir n { … }', silencio: 'silencio 1/4;',
  forte: 'dinámica', medio: 'dinámica', suave: 'dinámica',
};
const LETRA_PALABRA = /[A-Za-z0-9_]/;
const MAXIMO = 10;

// Opciones:
//   soloCorreccion: solo ofrece la corrección de una reservada mal escrita (al poner el cursor sobre ella).
//   forzar: muestra opciones aunque no se haya escrito nada todavía (Ctrl+Espacio).
export function sugerir(texto, cursor, analisis, { soloCorreccion = false, forzar = false } = {}) {
  // La palabra bajo el cursor: [inicio, fin).
  let inicio = cursor, fin = cursor;
  while (inicio > 0 && LETRA_PALABRA.test(texto[inicio - 1])) inicio--;
  while (fin < texto.length && LETRA_PALABRA.test(texto[fin])) fin++;
  const palabra = texto.slice(inicio, fin);
  if (!palabra && !forzar) return null;
  if (enComentarioOCadena(texto, inicio, analisis.tokens)) return null;

  const tokens = analisis.tokens.filter((t) => t.tipo !== 'AUX_ERROR' && t.tipo !== 'TK_FNA');
  const token = palabra ? tokens.find((t) => t.inicio === inicio && t.fin === fin) : null;
  if (palabra && !token) return null;                                  // no es un ID ni una reservada (p. ej. C4)
  if (token && token.tipo !== 'ID' && !token.tipo.startsWith('PR_')) return null;
  const anterior = [...tokens].reverse().find((t) => t.fin <= inicio);

  const opciones = [];
  const correccion = token?.sugerencia ?? (token?.tipo === 'ID' ? reservadaParecida(palabra)?.palabra : null);
  if (correccion && (soloCorreccion ? token?.sugerencia : !esPrefijo(palabra, correccion)))
    opciones.push({ texto: correccion, detalle: `¿quisiste decir '${correccion}'?`, clase: 'correccion' });
  if (soloCorreccion) return opciones.length ? { inicio, fin, palabra, opciones } : null;

  for (const c of candidatos(anterior, analisis)) {
    if (c.texto !== palabra && esPrefijo(palabra, c.texto) && !opciones.some((o) => o.texto === c.texto)) opciones.push(c);
  }
  // Si lo que hay ya está completo y no hay nada más largo que ofrecer, no se muestra nada.
  return opciones.length ? { inicio, fin, palabra, opciones: opciones.slice(0, MAXIMO) } : null;
}

const esPrefijo = (palabra, candidato) => candidato.startsWith(palabra);

function candidatos(anterior, analisis) {
  if (anterior?.tipo === 'PR_PATRON' || anterior?.tipo === 'PR_PISTA') return [];
  if (anterior?.tipo === 'PR_TOCAR') {
    // Los patrones declarados, tomados del árbol sintáctico (sin repetir nombres).
    const nombres = new Set((analisis.arbol?.hijos ?? []).filter((n) => n.tipo === 'Patron').map((n) => n.atributos.nombre));
    return [...nombres].map((nombre) => ({ texto: nombre, detalle: 'patrón', clase: 'patron' }));
  }
  return [...RESERVADAS.keys()].sort().map((p) => ({ texto: p, detalle: USO[p] ?? 'palabra reservada', clase: 'reservada' }));
}

// ¿La posición está dentro de un comentario `// ...` o de una cadena "..."?
function enComentarioOCadena(texto, pos, tokens) {
  if (tokens.some((t) => t.tipo === 'LIT_CADENA' && t.inicio < pos && pos < t.fin)) return true;
  const ini = texto.lastIndexOf('\n', pos - 1) + 1;
  let dentroCadena = false;
  for (let i = ini; i < pos; i++) {
    if (texto[i] === '"') dentroCadena = !dentroCadena;
    else if (!dentroCadena && texto[i] === '/' && texto[i + 1] === '/') return true;
  }
  return dentroCadena;
}
