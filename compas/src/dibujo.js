// Distribución (layout) del árbol sintáctico para dibujarlo como diagrama.
//
// Es una función pura: recibe el árbol y devuelve rectángulos y líneas con
// coordenadas, sin tocar el DOM. Así se puede probar en Node y la interfaz solo
// se ocupa de pintar. Regla de colocación (la clásica para árboles):
//   - el ancho de un subárbol = max(ancho de su propio cuadro, suma de anchos de sus hijos + huecos)
//   - los hijos se reparten de izquierda a derecha y el padre se centra entre el centro del
//     primer hijo y el del último (sin salirse del espacio de su subárbol)
//   - la altura (y) depende solo de la profundidad.

export const CAJA = { anchoCar: 7.4, relleno: 10, alto: 44, hueco: 14, nivel: 46, minAncho: 72, maxResumen: 30 };
export const MAX_NODOS_DIBUJO = 1500;   // más que esto el SVG se vuelve lento: la interfaz usa la lista

const frac = (f) => (f && typeof f === 'object' ? `${f.numerador}/${f.denominador}` : String(f));
const corto = (s, max) => (s.length > max ? s.slice(0, max - 1) + '…' : s);

// Segunda línea del cuadro: lo más importante del nodo en poco espacio.
export function resumenNodo(n) {
  const a = n.atributos;
  // Árbol de derivación: no terminal -> número de producción; terminal -> su lexema.
  if (n.clase === 'nt') return a.produccion ? `P${a.produccion}` : '';
  if (n.clase === 't') return a.lexema;
  if (n.clase === 'eps') return '';
  if (n.clase === 'pendiente') return 'sin derivar';
  switch (n.tipo) {
    case 'Programa': return `${n.hijos.length} declaraciones`;
    case 'DeclTempo': return `${a.bpm} bpm`;
    case 'DeclCompas': return `${a.numerador}/${a.denominador}`;
    case 'Patron': return a.nombre;
    case 'Pista': return a.titulo ? `${a.nombre} "${a.titulo}"` : a.nombre;
    case 'Nota': return `${a.nota} ${frac(a.duracion)}${a.dinamica ? ' ' + a.dinamica : ''}`;
    case 'Silencio': return frac(a.duracion);
    case 'CambioDinamica': return `${a.desde} ${a.tipo === 'crescendo' ? '<' : '>'} ${a.hasta}`;
    case 'Tocar': return a.transposicion ? `${a.patron} ${a.transposicion > 0 ? '+' : ''}${a.transposicion}` : a.patron;
    case 'Repetir': return `×${a.veces}`;
    case 'CambioTempo': return `${a.desde} → ${a.hasta}`;
    case 'Error': return a.mensaje.replace(/^Error sintáctico /, '');
    default: return '';
  }
}

// Clase de color por familia de nodo.
export function familiaNodo(tipo, nodo) {
  if (nodo?.clase) return { nt: 'nt', t: 'term', eps: 'eps', pendiente: 'pendiente' }[nodo.clase];   // árbol de derivación
  if (tipo === 'Error') return 'error';
  if (tipo === 'Programa') return 'programa';
  if (tipo === 'Patron') return 'patron';
  if (tipo === 'Pista') return 'pista';
  if (tipo === 'DeclTempo' || tipo === 'DeclCompas') return 'decl';
  return 'evento';
}

export function contarNodos(n) {
  return 1 + n.hijos.reduce((s, h) => s + contarNodos(h), 0);
}

// Cuántos cuadros se dibujarían con esos nodos colapsados (recorrido barato, sin calcular posiciones).
export function contarVisibles(n, colapsados = new Set(), ruta = '') {
  if (n.hijos.length === 0 || colapsados.has(ruta)) return 1;
  let total = 1;
  n.hijos.forEach((h, i) => { total += contarVisibles(h, colapsados, ruta === '' ? String(i) : `${ruta}.${i}`); });
  return total;
}

// colapsados: Set de rutas ("0.2.1" = hijo 0 de la raíz → su hijo 2 → su hijo 1) cuyos hijos se ocultan.
export function distribuirArbol(raiz, colapsados = new Set()) {
  const { anchoCar, relleno, alto, hueco, nivel, minAncho, maxResumen } = CAJA;
  const nodos = [];
  const aristas = [];

  // 1) medir: crea el cuadro de cada nodo visible y el ancho que ocupa su subárbol
  function medir(n, ruta, profundidad) {
    const l2 = corto(resumenNodo(n), maxResumen);
    const ancho = Math.max(minAncho, Math.max(n.tipo.length, l2.length) * anchoCar + 2 * relleno);
    const colapsado = n.hijos.length > 0 && colapsados.has(ruta);
    const hijos = colapsado ? [] : n.hijos.map((h, i) => medir(h, ruta === '' ? String(i) : `${ruta}.${i}`, profundidad + 1));
    const anchoHijos = hijos.reduce((s, h) => s + h.subAncho, 0) + hueco * Math.max(0, hijos.length - 1);
    return {
      nodo: n, ruta, profundidad, l1: n.tipo, l2, ancho, colapsado, hijos,
      colapsable: n.hijos.length > 0, ocultos: colapsado ? n.hijos.length : 0,
      subAncho: Math.max(ancho, anchoHijos), anchoHijos,
    };
  }

  // 2) colocar: x del borde izquierdo del subárbol; el cuadro se centra sobre sus hijos
  function colocar(m, izq) {
    const centro = izq + m.subAncho / 2;
    const caja = { nodo: m.nodo, ruta: m.ruta, l1: m.l1, l2: m.l2, w: m.ancho, h: alto,
                   x: centro - m.ancho / 2, y: m.profundidad * (alto + nivel),
                   colapsable: m.colapsable, colapsado: m.colapsado, ocultos: m.ocultos,
                   familia: familiaNodo(m.nodo.tipo, m.nodo) };
    nodos.push(caja);
    let x = izq + (m.subAncho - m.anchoHijos) / 2;
    const colocados = [];
    for (const h of m.hijos) {
      const hijo = colocar(h, x);
      aristas.push({ de: caja, a: hijo });
      colocados.push(hijo);
      x += h.subAncho + hueco;
    }
    if (colocados.length) {
      const c1 = colocados[0], c2 = colocados[colocados.length - 1];
      const medio = ((c1.x + c1.w / 2) + (c2.x + c2.w / 2)) / 2;
      caja.x = Math.min(Math.max(medio - m.ancho / 2, izq), izq + m.subAncho - m.ancho);
    }
    return caja;
  }

  const medido = medir(raiz, '', 0);
  colocar(medido, 0);
  const profundidadMax = nodos.reduce((m, c) => Math.max(m, c.y), 0);
  return { nodos, aristas, ancho: medido.subAncho, alto: profundidadMax + alto };
}
