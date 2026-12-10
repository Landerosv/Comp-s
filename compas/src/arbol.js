// Representación en texto del árbol (para consola e interfaz).
const valor = (v) => (v === null ? 'null' : typeof v === 'object' ? `${v.numerador}/${v.denominador}` : JSON.stringify(v));

export function arbolATexto(nodo, nivel = 0) {
  const attrs = Object.entries(nodo.atributos).filter(([k]) => !k.startsWith('pos'))
    .map(([k, v]) => `${k}=${valor(v)}`).join(' ');
  const linea = `${'  '.repeat(nivel)}${nodo.tipo}${attrs ? ' ' + attrs : ''}  [${nodo.linea}:${nodo.columna}]`;
  return [linea, ...nodo.hijos.map((h) => arbolATexto(h, nivel + 1))].join('\n');
}
