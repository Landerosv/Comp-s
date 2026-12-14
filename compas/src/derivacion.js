// Árbol de derivación (árbol de análisis sintáctico concreto) de Compás.
import { EPS } from './ll1.js';
export const PROFUNDIDAD_MAXIMA = 1000;

// eventos: [{ produccion: { n, izq, der } } | { token }] en el orden en que ocurrieron.
// corte: cuántos eventos son válidos (null = todos). G: el análisis de la gramática (ll1.js).
export function construirDerivacion(eventos, corte, G) {
  const esNoTerminal = (s) => G.noTerminales.includes(s);
  const validos = (corte === null ? eventos : eventos.slice(0, corte)).filter((e) => !e.token || e.token.tipo !== 'TK_FNA');

  const raiz = nodo(G.producciones[0].izq, 0);
  const pendientes = [raiz];                  // pila: el tope es el siguiente símbolo a derivar
  let consistente = true;
  let aplicadas = 0;
  let profundidad = 0;

  for (const ev of validos) {
    const X = pendientes.pop();
    if (!X) { consistente = false; break; }
    if (ev.produccion) {
      if (!esNoTerminal(X.tipo) || ev.produccion.izq !== X.tipo) { consistente = false; pendientes.push(X); break; }
      expandir(X, ev.produccion, pendientes);
      aplicadas++;
      profundidad = Math.max(profundidad, X.profundidad + 1);
      if (profundidad > PROFUNDIDAD_MAXIMA) return { arbol: null, completo: false, producciones: aplicadas, demasiado: true };
    } else {
      if (esNoTerminal(X.tipo) || ev.token.tipo !== X.tipo) { consistente = false; pendientes.push(X); break; }
      Object.assign(X, { clase: 't', atributos: { lexema: ev.token.lexema }, linea: ev.token.linea,
                         columna: ev.token.columna, inicio: ev.token.inicio, fin: ev.token.fin });
    }
  }

  const completo = corte === null && consistente && pendientes.length === 0;
  for (const p of pendientes) { p.clase = 'pendiente'; p.atributos = { pendiente: 'no se derivó (error sintáctico)' }; }
  posiciones(raiz);
  return { arbol: raiz, completo, producciones: aplicadas };
}

function nodo(simbolo, profundidad) {
  return { tipo: simbolo, clase: 'nt', atributos: {}, hijos: [], linea: null, columna: null, inicio: null, fin: null, profundidad };
}

function expandir(X, p, pendientes) {
  X.atributos = { produccion: p.n, regla: `${p.izq} → ${p.der.length ? p.der.join(' ') : EPS}` };
  if (p.der.length === 0) {
    X.hijos = [{ ...nodo(EPS, X.profundidad + 1), clase: 'eps' }];
    return;
  }
  X.hijos = p.der.map((s) => nodo(s, X.profundidad + 1));
  for (let i = X.hijos.length - 1; i >= 0; i--) pendientes.push(X.hijos[i]);
}

// Recorridos sin recursión (el árbol puede ser muy profundo).
function preorden(raiz) {                     // nodos en orden: padre, luego hijos de izquierda a derecha
  const orden = [], pila = [raiz];
  while (pila.length) {
    const n = pila.pop();
    orden.push(n);
    for (let i = n.hijos.length - 1; i >= 0; i--) pila.push(n.hijos[i]);
  }
  return orden;
}

// Cada nodo abarca desde su primera hoja con token hasta la última. Un ε (o un símbolo sin derivar)
// toma la posición del siguiente token, para poder ubicarlo en el código.
function posiciones(raiz) {
  const orden = preorden(raiz);
  const hojas = orden.filter((n) => n.hijos.length === 0);
  let siguiente = null;
  for (let i = hojas.length - 1; i >= 0; i--) {
    const h = hojas[i];
    if (h.inicio !== null) siguiente = h;
    else if (siguiente) Object.assign(h, { linea: siguiente.linea, columna: siguiente.columna, inicio: siguiente.inicio, fin: siguiente.inicio });
  }
  const ultimo = hojas.findLast((h) => h.inicio !== null);
  for (const h of hojas) {
    if (h.inicio === null && ultimo) Object.assign(h, { linea: ultimo.linea, columna: ultimo.columna, inicio: ultimo.fin, fin: ultimo.fin });
    if (h.inicio === null) Object.assign(h, { linea: 1, columna: 1, inicio: 0, fin: 0 });
  }
  for (let i = orden.length - 1; i >= 0; i--) {          // al revés del preorden: los hijos antes que el padre
    const n = orden[i];
    if (!n.hijos.length) continue;
    const conTexto = n.hijos.filter((h) => h.fin > h.inicio);
    const a = conTexto[0] ?? n.hijos[0], b = conTexto.at(-1) ?? n.hijos[0];
    Object.assign(n, { linea: a.linea, columna: a.columna, inicio: a.inicio, fin: b.fin });
  }
}

// Las hojas con token, de izquierda a derecha (deben ser exactamente los tokens del programa).
export function fronteraDerivacion(arbol) {
  return preorden(arbol).filter((n) => n.clase === 't');
}
