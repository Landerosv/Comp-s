// Interfaz web de Compás (léxico + sintáctico). Usa los mismos módulos que la línea de comandos.
import { analizar as analizarTodo, ACCION } from '../src/index.js';
import { sugerir } from '../src/autocompletar.js';
import { GRAMATICA } from '../src/gramatica.js';
import { distribuirArbol, contarVisibles, MAX_NODOS_DIBUJO } from '../src/dibujo.js';
import { analizarGramatica, EPS } from '../src/ll1.js';
import { T } from '../src/tokens.js';
import { crearVistaAutomata } from './automata.js';

const $ = (id) => document.getElementById(id);
const editor = $('editor');
const cuerpo = $('tokens');
const listaErrores = $('errores');
const cajaErrores = $('errores-caja');
const resumen = $('resumen');
const gutter = $('gutter');
const resaltado = $('resaltado');
const sinErrores = $('sin-errores');
const contErrores = $('cont-errores');
const listaErroresSint = $('errores-sint');
const cajaErroresSint = $('errores-sint-caja');
const contenedorArbol = $('arbol');
const estadoSintaxis = $('sintaxis-estado');

// Pinta el texto usando los tokens del lexer; los huecos son espacios o comentarios.
let rangoAuto = null;                  // lexema que se está trazando en la pestaña Autómata
let ultimoPintado = null;
function pintar(texto, tokens, marcas) {
  ultimoPintado = [texto, tokens, marcas];
  const frag = document.createDocumentFragment();
  const poner = (t, clase) => {
    if (!t) return;
    if (!clase) { frag.append(t); return; }
    const s = document.createElement('span');
    s.className = clase;
    s.textContent = t;                 // textContent: nunca se interpreta como HTML
    frag.append(s);
  };
  function hueco(s, base) {
    // Un espacio o comentario que se está trazando en el Autómata también se resalta.
    if (rangoAuto && rangoAuto.inicio >= base && rangoAuto.fin <= base + s.length && rangoAuto.fin > rangoAuto.inicio) {
      const a = rangoAuto.inicio - base, b = rangoAuto.fin - base;
      hueco(s.slice(0, a), -Infinity);
      poner(s.slice(a, b), s.slice(a, a + 2) === '//' ? 'h-com h-auto' : 'h-auto');
      hueco(s.slice(b), -Infinity);
      return;
    }
    while (s) {
      const i = s.indexOf('//');
      if (i === -1) { poner(s); return; }
      poner(s.slice(0, i));
      let f = s.indexOf('\n', i);
      if (f === -1) f = s.length;
      poner(s.slice(i, f), 'h-com');
      s = s.slice(f);
    }
  }
  let pos = 0;
  for (const t of tokens) {
    if (t.tipo === 'TK_FNA') break;
    hueco(texto.slice(pos, t.inicio), pos);
    poner(t.lexema, 'h-' + categoria(t.tipo) + (marcas.has(t.inicio) ? ' h-sint' : '')
      + (rangoAuto && rangoAuto.inicio === t.inicio ? ' h-auto' : ''));
    pos = t.fin;
  }
  hueco(texto.slice(pos), pos);
  frag.append('\n');                   // un <pre> ignora el último salto de línea; este mantiene la altura igual
  resaltado.replaceChildren(frag);
}
function numerarLineas() {
  const n = editor.value.split('\n').length;
  gutter.textContent = Array.from({ length: n }, (_, i) => i + 1).join('\n');
}
editor.addEventListener('scroll', () => {
  gutter.scrollTop = resaltado.scrollTop = editor.scrollTop;
  resaltado.scrollLeft = editor.scrollLeft;
});

// Categoría de color según el prefijo del tipo de token.
function categoria(tipo) {
  if (tipo.startsWith('PR_')) return 'pr';
  if (tipo.startsWith('LIT_')) return 'lit';
  if (tipo.startsWith('OP_')) return 'op';
  if (tipo.startsWith('DEL_')) return 'del';
  if (tipo === 'AUX_ERROR') return 'err';
  if (tipo === 'TK_FNA') return 'fin';
  return 'id';
}

function mostrarValor(v) {
  if (v === null) return '—';
  if (typeof v === 'object') return `${v.numerador}/${v.denominador}`;
  return String(v);
}
// Selecciona en el editor el fragmento [inicio, fin) del token.

const ALTO_LINEA = 21;                 // 14px × 1.5 (ver estilos.css)
function seleccionar(t) {
  editor.focus();
  editor.setSelectionRange(t.inicio, t.fin);
  // Lleva la selección a la vista (el navegador no siempre desplaza un textarea ya enfocado).
  const linea = editor.value.slice(0, t.inicio).split('\n').length;
  const y = (linea - 1) * ALTO_LINEA;
  if (y < editor.scrollTop || y > editor.scrollTop + editor.clientHeight - 2 * ALTO_LINEA)
    editor.scrollTop = Math.max(0, y - editor.clientHeight / 3);
  actualizarCursor();
}

// ---- Árbol sintáctico (nodos { tipo, atributos, hijos, linea, columna, inicio, fin }) ----
function textoAtributo(v) {
  if (v === null) return 'null';
  if (typeof v === 'object') return `${v.numerador}/${v.denominador}`;
  return typeof v === 'string' ? JSON.stringify(v) : String(v);
}
function span(clase, texto) {
  const e = document.createElement('span');
  e.className = clase;
  e.textContent = texto;               // textContent: nada del programa se interpreta como HTML
  return e;
}
function nodoDOM(n) {
  const esError = n.tipo === 'Error';
  const fila = document.createDocumentFragment();
  fila.append(span('nodo-tipo', n.tipo));
  if (esError) {
    const m = n.atributos.mensaje;                   // el tipo ya dice "Error": se quita el prefijo repetido
    const prefijo = 'Error sintáctico ';
    fila.append(' ', span('nodo-msg', m.startsWith(prefijo) ? m.slice(prefijo.length) : m));
  } else {
    for (const [k, v] of Object.entries(n.atributos)) {
      if (k.startsWith('pos')) continue;             // posiciones auxiliares para el semántico
      fila.append(' ', span('nodo-clave', k + '='), span('nodo-valor', textoAtributo(v)));
    }
  }
  fila.append(span('nodo-pos', `[${n.linea}:${n.columna}]`));

  let el;
  if (n.hijos.length) {
    el = document.createElement('details');
    el.open = true;
    const resumenNodo = document.createElement('summary');
    resumenNodo.append(fila);
    resumenNodo.addEventListener('click', () => seleccionar(n));
    const hijos = document.createElement('div');
    hijos.className = 'nodo-hijos';
    for (const h of n.hijos) hijos.append(nodoDOM(h));
    el.append(resumenNodo, hijos);
  } else {
    el = document.createElement('div');
    el.className = 'nodo-hoja';
    el.append(fila);
    el.addEventListener('click', () => seleccionar(n));
  }
  if (esError || n.clase === 'pendiente') el.classList.add('nodo-error');
  return el;
}
// ---- Árbol dibujado (SVG) ----
const SVG = 'http://www.w3.org/2000/svg';
let ultimoArbol = null;
let ultimaDerivacion = null;            // { arbol, completo, producciones }
let ultimoCompleto = false;
let tipoArbol = 'sintactico';           // 'sintactico' (abstracto) o 'derivacion'
const arbolActual = () => (tipoArbol === 'derivacion' ? ultimaDerivacion?.arbol : ultimoArbol) ?? null;
let vista = 'dibujo';
const colapsados = new Set();           // rutas de nodos con el subárbol oculto
let rutaSeleccionada = null;

function el(nombre, attrs = {}, texto) {
  const e = document.createElementNS(SVG, nombre);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  if (texto !== undefined) e.textContent = texto;     // textContent: el texto del programa nunca es HTML
  return e;
}

let zoom = null;                         // null = automático (ajusta al ancho del panel, entre 55 % y 100 %)
let factorActual = 1;
let centrarRaiz = true;                  // la próxima vez que se dibuje, centrar la vista en la raíz
let geometria = { raizX: 0 };

function svgArbol(arbol) {
  const d = distribuirArbol(arbol, colapsados);
  const margen = 12;
  const W = d.ancho + 2 * margen, H = d.alto + 2 * margen + 16;
  factorActual = zoom ?? Math.min(1, Math.max(0.55, ($('dibujo').clientWidth - 2) / W));
  geometria = { raizX: d.nodos[0].x + d.nodos[0].w / 2 + margen };
  const svg = el('svg', { width: W * factorActual, height: H * factorActual, viewBox: `0 0 ${W} ${H}`,
                          class: 'svg-arbol', role: 'img', 'aria-label': 'Árbol sintáctico' });
  const g = el('g', { transform: `translate(${margen},${margen})` });
  svg.append(g);
  for (const e of d.aristas) {
    const x1 = e.de.x + e.de.w / 2, y1 = e.de.y + e.de.h, x2 = e.a.x + e.a.w / 2, y2 = e.a.y;
    const my = (y1 + y2) / 2;
    g.append(el('path', { class: 'arista', d: `M${x1},${y1} C${x1},${my} ${x2},${my} ${x2},${y2}` }));
  }
  for (const c of d.nodos) {
    const n = c.nodo;
    const grupo = el('g', { class: `d-nodo d-${c.familia}${c.ruta === rutaSeleccionada ? ' sel' : ''}`,
                            transform: `translate(${c.x},${c.y})`, tabindex: '0' });
    grupo.append(el('title', {}, `${n.atributos.regla ?? n.tipo} [${n.linea}:${n.columna}]`));
    grupo.append(el('rect', { width: c.w, height: c.h, rx: 7 }));
    grupo.append(el('text', { class: 'd-tipo', x: c.w / 2, y: 18, 'text-anchor': 'middle' }, c.l1));
    grupo.append(el('text', { class: 'd-res', x: c.w / 2, y: 34, 'text-anchor': 'middle' }, c.l2));
    grupo.addEventListener('click', () => {
      rutaSeleccionada = c.ruta;
      svg.querySelectorAll('.d-nodo.sel').forEach((x) => x.classList.remove('sel'));
      grupo.classList.add('sel');
      seleccionar(n);
    });
    g.append(grupo);
    if (c.colapsable) {                                  // círculo bajo el cuadro: −  (oculta)  /  +N (muestra)
      const t = el('g', { class: 'd-toggle', transform: `translate(${c.x + c.w / 2},${c.y + c.h + 14})` });
      t.append(el('title', {}, c.colapsado ? `Mostrar ${c.ocultos} nodos` : 'Ocultar subárbol'));
      t.append(el('circle', { r: c.colapsado ? 13 : 9 }));
      t.append(el('text', { y: 4, 'text-anchor': 'middle' }, c.colapsado ? `+${c.ocultos}` : '−'));
      t.addEventListener('click', (ev) => {
        ev.stopPropagation();
        if (c.colapsado) colapsados.delete(c.ruta); else colapsados.add(c.ruta);
        pintarArbol();
      });
      g.append(t);
    }
  }
  return svg;
}

// Muestra el árbol en la vista elegida; si es demasiado grande para SVG, cae a la lista.
function pintarArbol() {
  const arbol = arbolActual();
  $('arbol-sintactico').classList.toggle('activa', tipoArbol === 'sintactico');
  $('arbol-derivacion').classList.toggle('activa', tipoArbol === 'derivacion');
  $('arbol-sintactico').setAttribute('aria-pressed', String(tipoArbol === 'sintactico'));
  $('arbol-derivacion').setAttribute('aria-pressed', String(tipoArbol === 'derivacion'));
  $('vista-dibujo').classList.toggle('activa', vista === 'dibujo');
  $('vista-lista').classList.toggle('activa', vista === 'lista');
  $('vista-dibujo').setAttribute('aria-pressed', String(vista === 'dibujo'));
  $('vista-lista').setAttribute('aria-pressed', String(vista === 'lista'));
  const demasiado = vista === 'dibujo' && arbol && contarVisibles(arbol, colapsados) > MAX_NODOS_DIBUJO;
  const dibujar = vista === 'dibujo' && arbol && !demasiado;
  const caja = $('dibujo');
  const scrollPrevio = [caja.scrollLeft, caja.scrollTop];
  caja.hidden = !dibujar;
  contenedorArbol.hidden = dibujar;
  caja.replaceChildren();
  contenedorArbol.replaceChildren();
  const aviso = $('aviso-dibujo');
  aviso.hidden = !demasiado;
  aviso.textContent = demasiado
    ? `El árbol tiene más de ${MAX_NODOS_DIBUJO} nodos: se muestra como lista porque dibujarlo sería muy lento. Con «Contraer todo» o con los círculos puedes ocultar partes hasta que quepa.` : '';
  if (!arbol) return;
  if (dibujar) {
    const [izq, arr] = scrollPrevio;
    caja.append(svgArbol(arbol));
    caja.scrollTop = arr;
    caja.scrollLeft = centrarRaiz ? Math.max(0, geometria.raizX * factorActual - caja.clientWidth / 2) : izq;
    centrarRaiz = false;
  } else contenedorArbol.append(nodoDOM(arbol));
}

function actualizarEstadoArbol() {
  const arbol = ultimoArbol, d = ultimaDerivacion;
  if (tipoArbol === 'derivacion') {
    if (!d) { estadoSintaxis.textContent = 'No se pudo construir el árbol de derivación.'; return; }
    if (d.demasiado) {
      estadoSintaxis.textContent = 'El programa es demasiado grande para mostrar su árbol de derivación ' +
        '(más de 1000 niveles: cada declaración, instrucción o evento agrega uno). El árbol sintáctico sí se muestra.';
      return;
    }
    estadoSintaxis.textContent = d.completo
      ? `Árbol de derivación: ${d.producciones} producciones aplicadas (derivación por la izquierda).` +
        (ultimoCompleto ? '' : ' Incluye las reservadas mal escritas ya corregidas.')
      : `Árbol de derivación parcial: llega hasta el primer error sintáctico; lo que sigue queda «sin derivar».`;
  } else if (arbol) {
    const nErr = contarNodosError(arbol);
    estadoSintaxis.textContent = ultimoCompleto
      ? `Árbol completo: ${arbol.hijos.length} declaraciones, sin errores sintácticos.`
      : `Árbol parcial: ${nErr} nodo${nErr === 1 ? '' : 's'} Error donde se descartaron tokens al recuperarse.`;
  } else {
    estadoSintaxis.textContent = 'No se pudo construir el árbol.';
  }
}

const contarNodosError = (n) => (n.tipo === 'Error' ? 1 : 0) + n.hijos.reduce((a, h) => a + contarNodosError(h), 0);

function celda(texto, clase) {
  const td = document.createElement('td');
  td.textContent = texto;            // textContent: el lexema nunca se interpreta como HTML
  if (clase) td.className = clase;
  return td;
}

// ---- Entrada del parser: los tokens que realmente recibe (sin AUX_ERROR) ----
const MAX_FICHAS = 400;
function mostrarEntradaParser(tokens) {
  const entrada = tokens.filter((t) => t.tipo !== 'AUX_ERROR');
  const caja = $('entrada-fichas');
  caja.replaceChildren();
  for (const t of entrada.slice(0, MAX_FICHAS)) {
    const f = document.createElement('button');
    f.type = 'button';
    f.className = 'ficha';
    f.textContent = t.tipo === 'TK_FNA' ? '$' : (t.lexema || t.tipo);
    f.title = `${t.tipo} · ${t.linea}:${t.columna}`;
    f.addEventListener('click', () => seleccionar(t));
    caja.append(f);
  }
  if (entrada.length > MAX_FICHAS) caja.append(span('ficha-mas', `… y ${entrada.length - MAX_FICHAS} más`));
  const omitidos = tokens.length - entrada.length;
  $('entrada-resumen').textContent = `Entrada del parser: ${entrada.length} tokens` +
    (omitidos ? ` (${omitidos} de error léxico omitido${omitidos === 1 ? '' : 's'})` : '');
}

// ---- Tabla de símbolos ----
const claseSimbolo = (tipo) => tipo === 'palabra reservada' ? 'cat-pr' : tipo?.startsWith('literal') ? 'cat-lit'
  : tipo === 'operador' ? 'cat-op' : tipo === 'delimitador' ? 'cat-del' : 'cat-id';
function mostrarSimbolos(tabla) {
  const t = $('tabla-simbolos');
  t.replaceChildren();
  const cab = document.createElement('tr');
  for (const h of ['#', 'Nombre', 'Tipo', 'Renglón', 'Columna']) {
    const th = document.createElement('th'); th.textContent = h; cab.append(th);
  }
  const thead = document.createElement('thead'); thead.append(cab); t.append(thead);
  const tb = document.createElement('tbody');
  for (const s of tabla.simbolos) {
    const tr = document.createElement('tr');
    // Una fila con tipo null la insertó el léxico y el sintáctico nunca encontró su declaración.
    // Las palabras reservadas que no aparecen en el programa no tienen renglón ni columna.
    tr.append(celda(String(s.numero)), celda(s.nombre, claseSimbolo(s.tipo)),
              celda(s.tipo ?? '(sin declarar)'), celda(String(s.renglon ?? '—')), celda(String(s.columna ?? '—')));
    if (s.tipo === null) tr.classList.add('sin-declarar');
    if (s.redeclaraciones.length) {
      tr.classList.add('aviso');
      tr.title = s.redeclaraciones.map((r) => `'${s.nombre}' se declara otra vez (${r.tipo}) en ${r.renglon}:${r.columna}`).join('\n');
    }
    if (s.inicio !== null) tr.addEventListener('click', () => seleccionar(s));
    tb.append(tr);
  }
  t.append(tb);

  const lista = $('sin-definir');
  lista.replaceChildren();
  for (const u of tabla.sinDefinir) {
    const li = document.createElement('li');
    li.textContent = `${u.renglon}:${u.columna} — se toca '${u.nombre}', que nunca se declara`;
    li.addEventListener('click', () => seleccionar(u));
    lista.append(li);
  }
  $('sin-definir-caja').hidden = tabla.sinDefinir.length === 0;
  const k = tabla.simbolos.length;
  $('simbolos-estado').textContent = k
    ? `${k} símbolo${k === 1 ? '' : 's'} en la tabla.` : 'La tabla está vacía: el programa no tiene lexemas.';
}

// ---- Autómata: el lexema que se traza se resalta en el editor (sin quitarle el foco a la pestaña) ----
const vistaAutomata = crearVistaAutomata({
  onResaltar(t) {
    const nuevo = t ? { inicio: t.inicio, fin: t.fin } : null;
    if (nuevo?.inicio === rangoAuto?.inicio && nuevo?.fin === rangoAuto?.fin) return;
    rangoAuto = nuevo;
    if (ultimoPintado) pintar(...ultimoPintado);
    if (!t || document.activeElement === editor) return;
    const y = (editor.value.slice(0, t.inicio).split('\n').length - 1) * ALTO_LINEA;
    if (y < editor.scrollTop || y > editor.scrollTop + editor.clientHeight - 2 * ALTO_LINEA) {
      editor.scrollTop = Math.max(0, y - editor.clientHeight / 3);
      editor.dispatchEvent(new Event('scroll'));
    }
  },
});

let ultimoAnalisis = null;              // lo usa el autocompletado
function analizar() {
  numerarLineas();
  const r = analizarTodo(editor.value);
  ultimoAnalisis = r;
  const { tokens, arbol, completo } = r;
  const errores = r.erroresLexicos;
  const detallesLex = r.detallesLexicos;        // cada error léxico con su posición
  const erroresSint = r.erroresSintacticos;
  const detalles = r.detallesSintacticos;
  // Un token del lexer se subraya si ahí falló el sintáctico (el EOF no tiene texto que subrayar).
  const marcas = new Set(detalles.filter((d) => d.fin > d.inicio).map((d) => d.inicio));
  pintar(editor.value, tokens, marcas);
  cuerpo.replaceChildren();
  for (const t of tokens) {
    const tr = document.createElement('tr');
    const cat = categoria(t.tipo);
        if (cat === 'err') tr.className = 'err';
    tr.append(
      celda(`${t.linea}:${t.columna}`),
      celda(t.tipo, cat),
      celda(t.lexema === '' ? '—' : t.lexema),
      // un ID apunta a su fila de la tabla de símbolos;
      celda(t.simbolo ? `→ fila ${t.simbolo}` : mostrarValor(t.valor)),
      celda(ACCION[t.tipo], 'accion'),
    );
    tr.addEventListener('click', () => seleccionar(t));
    cuerpo.append(tr);
  }

  // Errores léxicos (símbolos inesperados y reservadas mal escritas), cada uno con su posición.
  listaErrores.replaceChildren();
  errores.forEach((mensaje, i) => {
    const li = itemError(mensaje, detallesLex[i]);
    li.addEventListener('click', () => seleccionar(detallesLex[i]));
    listaErrores.append(li);
  });
  cajaErrores.hidden = errores.length === 0;

  // Errores sintácticos: cada detalle trae su posición (inicio/fin) para seleccionarlo en el código.
  listaErroresSint.replaceChildren();
  erroresSint.forEach((mensaje, i) => {
    const li = itemError(mensaje, detalles[i]);
    li.addEventListener('click', () => seleccionar(detalles[i]));
    listaErroresSint.append(li);
  });
  cajaErroresSint.hidden = erroresSint.length === 0;

  const total = errores.length + erroresSint.length;
  sinErrores.hidden = total > 0;
  contErrores.textContent = total || '';

  // Árbol sintáctico
  ultimoArbol = arbol;
  ultimaDerivacion = r.derivacion;
  ultimoCompleto = completo;
  pintarArbol();
  actualizarEstadoArbol();

  vistaAutomata.actualizar(editor.value);
  if (!$('panel-automata').hidden) vistaAutomata.mostrar();
  mostrarEntradaParser(tokens);
  mostrarSimbolos(r.tablaSimbolos);

  const n = tokens.length - 1;       // sin contar TK_FNA
  const plural = (k, uno, varios) => `${k} ${k === 1 ? uno : varios}`;
  resumen.textContent = `${plural(n, 'token', 'tokens')} · ${plural(errores.length, 'error léxico', 'errores léxicos')} · ${plural(erroresSint.length, 'sintáctico', 'sintácticos')}`;
  resumen.className = total ? 'mal' : '';
  $('cont-tokens').textContent = n || '';
  $('cont-simbolos').textContent = r.tablaSimbolos.simbolos.length || '';

  // Barra de estado: resumen y primer error (clic para ir a él).
  const estado = $('estado-analisis');
  estado.className = 'estado ' + (total ? 'mal' : 'ok');
  estado.textContent = total ? `✖ ${total} error${total === 1 ? '' : 'es'}` : '✔ Sin errores';
  const primero = [...detallesLex.map((d, i) => ({ pos: d, msg: errores[i] })),
                   ...detalles.map((d, i) => ({ pos: d, msg: erroresSint[i] }))]
    .sort((a, b) => a.pos.inicio - b.pos.inicio)[0];
  primerError = primero?.pos ?? null;
  $('estado-mensaje').textContent = primero
    ? `${primero.pos.linea}:${primero.pos.columna}  ${primero.msg.slice(primero.msg.indexOf('): ') + 3)}` : '';
  $('estado-mensaje').title = primero ? primero.msg : '';
}

// Un elemento de la lista de errores: chip "línea:col" + mensaje sin el prefijo de posición.
function itemError(mensaje, pos) {
  const li = document.createElement('li');
  const corte = mensaje.indexOf('): ');
  li.append(span('pos', pos ? `${pos.linea}:${pos.columna}` : '?'),
            corte === -1 ? mensaje : mensaje.slice(0, mensaje.indexOf(' (')) + ': ' + mensaje.slice(corte + 3));
  li.title = mensaje;
  return li;
}

// ---- Barra de estado ----
let primerError = null;
function actualizarCursor() {
  const antes = editor.value.slice(0, editor.selectionStart).split('\n');
  const sel = editor.selectionEnd - editor.selectionStart;
  $('estado-cursor').textContent = `Lín ${antes.length}, Col ${antes.at(-1).length + 1}` + (sel ? ` (${sel} sel.)` : '');
}
document.addEventListener('selectionchange', () => {
  if (document.activeElement !== editor) return;
  actualizarCursor();
  if (!$('panel-automata').hidden) vistaAutomata.seguirCursor(editor.selectionStart);
});
$('estado-analisis').addEventListener('click', () => activar($('tab-errores')));
$('estado-mensaje').addEventListener('click', () => { if (primerError) seleccionar(primerError); });

const CLAVE_CODIGO = 'compas-codigo';
editor.addEventListener('input', (e) => {
  analizar();
  try { localStorage.setItem(CLAVE_CODIGO, editor.value); } catch { /* almacenamiento no disponible */ }
  // Autocompletado: se abre al escribir letras; al borrar se actualiza si ya estaba abierto.
  if (aceptandoSugerencia) return;
  if (e.inputType === 'insertText' && /^[A-Za-z0-9_]$/.test(e.data ?? '')) mostrarSugerencias();
  else if (e.inputType === 'deleteContentBackward' && sugerencia) mostrarSugerencias();
  else ocultarSugerencias();
});

// ---- Autocompletado (como VS Code): lista bajo el cursor; Tab o Enter acepta, ↑↓ elige, Esc cierra ----
// Al escribir sugiere palabras reservadas (o, después de `tocar`, tus patrones). Si el cursor queda sobre
// una reservada mal escrita (subrayada como error), ofrece la corrección. Ctrl+Espacio la abre a mano.
const cajaSugerencias = $('sugerencias'), listaSugerencias = $('sugerencias-lista');
let sugerencia = null;                  // { inicio, fin, palabra, opciones, elegida } o null si está cerrada
let aceptandoSugerencia = false;
let anchoLetra = 0;

function mostrarSugerencias(opciones = {}) {
  const a = editor.selectionStart;
  const s = a === editor.selectionEnd && ultimoAnalisis ? sugerir(editor.value, a, ultimoAnalisis, opciones) : null;
  if (!s) { ocultarSugerencias(); return; }
  sugerencia = { ...s, elegida: 0 };
  listaSugerencias.replaceChildren(...s.opciones.map((o, i) => {
    const li = document.createElement('li');
    li.setAttribute('role', 'option');
    li.className = o.clase;
    const texto = document.createElement('b'); texto.textContent = o.texto;
    const detalle = document.createElement('small'); detalle.textContent = o.detalle;
    li.append(texto, detalle);
    li.addEventListener('mousedown', (ev) => { ev.preventDefault(); aceptarSugerencia(i); });   // sin quitar el foco al editor
    return li;
  }));
  marcarElegida();
  cajaSugerencias.hidden = false;
  colocarSugerencias();
}

function ocultarSugerencias() {
  sugerencia = null;
  cajaSugerencias.hidden = true;
}

function marcarElegida() {
  [...listaSugerencias.children].forEach((li, i) => li.setAttribute('aria-selected', String(i === sugerencia.elegida)));
  listaSugerencias.children[sugerencia.elegida]?.scrollIntoView({ block: 'nearest' });
}

function aceptarSugerencia(i = sugerencia.elegida) {
  const { inicio, fin, opciones } = sugerencia;
  ocultarSugerencias();
  editor.setSelectionRange(inicio, fin);
  aceptandoSugerencia = true;
  try { insertar(opciones[i].texto); } finally { aceptandoSugerencia = false; }
}

// La lista se pone bajo el inicio de la palabra (arriba si no cabe abajo).
function colocarSugerencias() {
  if (!anchoLetra) {
    const lienzo = document.createElement('canvas').getContext('2d');
    lienzo.font = getComputedStyle(editor).font;
    anchoLetra = lienzo.measureText('M'.repeat(100)).width / 100;
  }
  const antes = editor.value.slice(0, sugerencia.inicio).split('\n');
  const columna = antes.at(-1).replace(/\t/g, '    ').length;
  const x = 10 + columna * anchoLetra - editor.scrollLeft;
  const yLinea = 10 + (antes.length - 1) * ALTO_LINEA - editor.scrollTop;
  const alto = cajaSugerencias.offsetHeight;
  const y = yLinea + ALTO_LINEA + alto <= editor.clientHeight ? yLinea + ALTO_LINEA : Math.max(0, yLinea - alto);
  cajaSugerencias.style.left = `${Math.max(0, Math.min(x, editor.clientWidth - cajaSugerencias.offsetWidth))}px`;
  cajaSugerencias.style.top = `${y}px`;
}

// Se registra en fase de captura para atender Tab/Enter/Esc antes que la sangría con Tab.
editor.addEventListener('keydown', (e) => {
  if (e.key === ' ' && e.ctrlKey) { e.preventDefault(); mostrarSugerencias({ forzar: true }); return; }
  if (!sugerencia) return;
  const n = sugerencia.opciones.length;
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
    sugerencia.elegida = (sugerencia.elegida + (e.key === 'ArrowDown' ? 1 : n - 1)) % n;
    marcarElegida();
  } else if ((e.key === 'Tab' && !e.shiftKey) || e.key === 'Enter') aceptarSugerencia();
  else if (e.key === 'Escape') ocultarSugerencias();
  else return;
  e.preventDefault();
  e.stopImmediatePropagation();
}, true);
editor.addEventListener('blur', ocultarSugerencias);
editor.addEventListener('scroll', () => { if (sugerencia) colocarSugerencias(); });
editor.addEventListener('mousedown', ocultarSugerencias);

// Al poner el cursor (clic o flechas) sobre una reservada mal escrita, ofrece la corrección.
document.addEventListener('selectionchange', () => {
  if (document.activeElement !== editor || aceptandoSugerencia) return;
  const a = editor.selectionStart;
  if (sugerencia) {
    if (a !== editor.selectionEnd || a < sugerencia.inicio || a > sugerencia.inicio + sugerencia.palabra.length + 1) ocultarSugerencias();
    return;
  }
  const t = ultimoAnalisis?.tokens.find((x) => x.sugerencia && x.inicio <= a && a <= x.fin);
  if (t) setTimeout(() => { if (!sugerencia) mostrarSugerencias({ soloCorreccion: true }); });
});

// Inserta texto como si se tecleara (conserva Ctrl+Z); si el navegador no lo permite, lo reemplaza a mano.
function insertar(texto) {
  if (!document.execCommand('insertText', false, texto)) {
    editor.setRangeText(texto, editor.selectionStart, editor.selectionEnd, 'end');
    editor.dispatchEvent(new Event('input'));
  }
}
// Tab / Shift+Tab: sangra o quita sangría (4 espacios) en vez de salir del editor. Esc deja salir con Tab.
const SANGRIA = '    ';
let tabLibre = false;
editor.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') { tabLibre = true; return; }
  if (e.key !== 'Tab' || tabLibre || e.ctrlKey || e.altKey || e.metaKey) return;
  e.preventDefault();
  const v = editor.value, a = editor.selectionStart, b = editor.selectionEnd;
  const multilinea = v.slice(a, b).includes('\n');
  const ini = a === 0 ? 0 : v.lastIndexOf('\n', a - 1) + 1;           // inicio de la línea del cursor
  if (!e.shiftKey && !multilinea) { insertar(SANGRIA.slice((a - ini) % 4)); return; }
  const fin = b > a && v[b - 1] === '\n' ? b - 1 : b;
  const lineas = v.slice(ini, fin).split('\n');
  const nuevas = lineas.map((l) => (e.shiftKey ? l.slice(Math.min(4, l.length - l.trimStart().length)) : SANGRIA + l));
  editor.setSelectionRange(ini, fin);
  insertar(nuevas.join('\n'));
  const primeraDif = nuevas[0].length - lineas[0].length;
  const nuevoA = Math.max(ini, a + primeraDif);
  editor.setSelectionRange(nuevoA, a === b ? nuevoA : ini + nuevas.join('\n').length);
});
editor.addEventListener('blur', () => { tabLibre = false; });

// ---- Abrir y guardar archivos ----
const nombreArchivo = $('nombre-archivo');
function cargarTexto(texto, nombre) {
  editor.value = texto.replace(/^\uFEFF/, '');    // quita el BOM si el archivo lo trae
  nombreArchivo.textContent = nombre ?? '';
  colapsados.clear(); rutaSeleccionada = null; centrarRaiz = true;   // el árbol dibujado empieza de cero
  editor.dispatchEvent(new Event('input'));
  editor.setSelectionRange(0, 0);
  editor.scrollTop = 0;
  editor.focus();
}
async function abrirArchivo(f) {
  if (!f) return;
  cargarTexto(await f.text(), f.name);
}
function guardar() {
  const nombre = nombreArchivo.textContent || 'pieza.compas';
  const url = URL.createObjectURL(new Blob([editor.value], { type: 'text/plain;charset=utf-8' }));
  const a = Object.assign(document.createElement('a'), { href: url, download: nombre });
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
const entradaArchivo = $('archivo');
$('btn-abrir').addEventListener('click', () => entradaArchivo.click());
entradaArchivo.addEventListener('change', () => { abrirArchivo(entradaArchivo.files[0]); entradaArchivo.value = ''; });
$('btn-guardar').addEventListener('click', guardar);
document.addEventListener('keydown', (e) => {
  if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
  const k = e.key.toLowerCase();
  if (k === 's') { e.preventDefault(); guardar(); }
  if (k === 'o') { e.preventDefault(); entradaArchivo.click(); }
});
const cajaEditor = document.querySelector('.editor-caja');
cajaEditor.addEventListener('dragover', (e) => { e.preventDefault(); cajaEditor.classList.add('soltar'); });
cajaEditor.addEventListener('dragleave', () => cajaEditor.classList.remove('soltar'));
cajaEditor.addEventListener('drop', (e) => {
  cajaEditor.classList.remove('soltar');
  if (!e.dataTransfer.files.length) return;      // texto arrastrado: lo maneja el textarea
  e.preventDefault();
  abrirArchivo(e.dataTransfer.files[0]);
});

// ---- Tema claro/oscuro (se recuerda entre visitas) ----
const raiz = document.documentElement;
const temaOscuro = () => raiz.dataset.tema ? raiz.dataset.tema === 'oscuro' : matchMedia('(prefers-color-scheme: dark)').matches;
$('btn-tema').addEventListener('click', () => {
  raiz.dataset.tema = temaOscuro() ? 'claro' : 'oscuro';
  try { localStorage.setItem('compas-tema', raiz.dataset.tema); } catch { /* sin almacenamiento */ }
});
$('btn-limpiar').addEventListener('click', () => cargarTexto('', ''));
$('btn-ejemplo').addEventListener('click', async () => {
  try {
    const r = await fetch('../ejemplos/pieza.compas');
    if (!r.ok) throw new Error(r.status);
    cargarTexto(await r.text(), 'pieza.compas');
  } catch {
    resumen.textContent = 'No se pudo cargar el ejemplo (¿abriste la página con el servidor?)';
    resumen.className = 'mal';
  }
});

// ---- Pestañas ----
const pestanas = document.querySelectorAll('[role="tab"]');
const paneles = document.querySelectorAll('[role="tabpanel"]');

function activar(boton) {
  pestanas.forEach((b) => {
    const activa = b === boton;
    b.classList.toggle('activa', activa);
    b.setAttribute('aria-selected', String(activa));
    b.tabIndex = activa ? 0 : -1;
  });
  boton.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  paneles.forEach((p) => { p.hidden = p.id !== boton.getAttribute('aria-controls'); });
  if (boton.id === 'tab-automata') { cargarAutomata(); vistaAutomata.mostrar(); }
  else vistaAutomata.ocultar();
  if (boton.id === 'tab-gramatica') cargarGramatica();
}
pestanas.forEach((b, i) => {
  b.tabIndex = b.classList.contains('activa') ? 0 : -1;
  b.addEventListener('click', () => activar(b));
  // Flechas, Inicio y Fin para moverse entre pestañas (patrón ARIA de tablist).
  b.addEventListener('keydown', (e) => {
    const n = pestanas.length;
    const j = { ArrowRight: i + 1, ArrowLeft: i - 1 + n, Home: 0, End: n - 1 }[e.key];
    if (j === undefined) return;
    e.preventDefault();
    const destino = pestanas[j % n];
    activar(destino);
    destino.focus();
  });
});

$('btn-expandir').addEventListener('click', () => {
  colapsados.clear();
  contenedorArbol.querySelectorAll('details').forEach((d) => { d.open = true; });
  pintarArbol();
});
$('btn-contraer').addEventListener('click', () => {
  colapsados.clear();
  // se ocultan los hijos de cada declaración: quedan la raíz y las declaraciones
  if (tipoArbol === 'derivacion') {
    (function recorrer(n, ruta) {
      if (n.tipo === 'Declaracion' && n.hijos.length) { colapsados.add(ruta); return; }
      n.hijos.forEach((h, i) => recorrer(h, ruta === '' ? String(i) : `${ruta}.${i}`));
    })(ultimaDerivacion?.arbol ?? { hijos: [] }, '');
  } else {
    (ultimoArbol?.hijos ?? []).forEach((h, i) => { if (h.hijos.length) colapsados.add(String(i)); });
  }
  contenedorArbol.querySelectorAll('details').forEach((d, i) => { d.open = i === 0; });
  pintarArbol();
});
for (const [id, t] of [['arbol-sintactico', 'sintactico'], ['arbol-derivacion', 'derivacion']]) {
  $(id).addEventListener('click', () => {
    if (tipoArbol === t) return;
    tipoArbol = t;
    colapsados.clear();                 // las rutas de un árbol no sirven para el otro
    rutaSeleccionada = null;
    centrarRaiz = true;
    pintarArbol();
    actualizarEstadoArbol();
  });
}
for (const [id, v] of [['vista-dibujo', 'dibujo'], ['vista-lista', 'lista']]) {
  $(id).addEventListener('click', () => { vista = v; centrarRaiz = true; pintarArbol(); });
}
const cambiarZoom = (nuevo) => { zoom = nuevo; centrarRaiz = true; pintarArbol(); };
$('zoom-menos').addEventListener('click', () => cambiarZoom(Math.max(0.3, factorActual - 0.15)));
$('zoom-mas').addEventListener('click', () => cambiarZoom(Math.min(2, factorActual + 0.15)));
$('zoom-ajustar').addEventListener('click', () => cambiarZoom(null));

// Ampliar: el árbol (con su barra de controles) ocupa toda la ventana; Esc o el mismo botón lo regresan.
// Al cambiar de tamaño se vuelve a dibujar para que el zoom automático use el nuevo ancho.
const zonaArbol = $('arbol-zona'), btnAmpliarArbol = $('arbol-ampliar');
function ampliarArbol(si) {
  zonaArbol.classList.toggle('ampliado', si);
  btnAmpliarArbol.textContent = si ? '✕ Cerrar' : '⛶ Ampliar';
  btnAmpliarArbol.setAttribute('aria-pressed', String(si));
  centrarRaiz = true;
  pintarArbol();
}
btnAmpliarArbol.addEventListener('click', () => ampliarArbol(!zonaArbol.classList.contains('ampliado')));
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && zonaArbol.classList.contains('ampliado')) ampliarArbol(false); });

// ---- Gramática: producciones, FIRST/FOLLOW y tabla predictiva M (calculadas en vivo) ----
let gramaticaLista = false;
function cargarGramatica() {
  if (gramaticaLista) return;
  const caja = $('gramatica-contenido');
  const R = analizarGramatica(GRAMATICA, { terminalesValidos: new Set(Object.values(T)) });
  const fin = GRAMATICA.fin;
  const nombre = (s) => (s === fin ? '$' : s);                      // $ = TK_FNA (fin de entrada)
  const orden = (set) => [...set].sort((a, b) => (a === EPS ? -1 : b === EPS ? 1
    : R.terminales.indexOf(a) - R.terminales.indexOf(b)));
  const conjunto = (set) => '{ ' + orden(set).map(nombre).join(', ') + ' }';
  const texto = (p) => `${p.izq} → ${p.der.length ? p.der.join(' ') : EPS}`;

  function tabla(cabeceras, filas) {                                 // filas: [[texto, clase?, titulo?], ...][]
    const t = document.createElement('table');
    const tr0 = t.createTHead().insertRow();
    for (const [txt, clase] of cabeceras) { const th = document.createElement('th'); th.textContent = txt; if (clase) th.className = clase; tr0.append(th); }
    const cuerpo = t.createTBody();
    for (const f of filas) {
      const tr = cuerpo.insertRow();
      for (const [txt, clase, titulo] of f) { const td = tr.insertCell(); td.textContent = txt; if (clase) td.className = clase; if (titulo) td.title = titulo; }
    }
    return t;
  }
  const titulo = (txt) => { const h = document.createElement('h4'); h.textContent = txt; return h; };

  caja.replaceChildren(
    titulo('1. Producciones'),
    tabla([['#'], ['Producción']], R.producciones.map((p) => [[`P${p.n}`, 'suave'], [texto(p), 'tk']])),
    titulo('2. Anulables, FIRST y FOLLOW'),
    tabla([['No terminal', 'nt'], ['Anulable'], ['FIRST'], ['FOLLOW']], R.noTerminales.map((A) =>
      [[A, 'nt'], [R.anulables.has(A) ? 'sí' : 'no'], [conjunto(R.FIRST.get(A)), 'tk'], [conjunto(R.FOLLOW.get(A)), 'tk']])),
    titulo('3. Tabla predictiva M[A, a]'),
    tabla([['', 'nt'], ...R.terminales.map((t) => [nombre(t)])], R.noTerminales.map((A) =>
      [[A, 'nt'], ...R.terminales.map((t) => {
        const ns = R.tabla.get(A).get(t);
        return ns ? [`P${ns[0]}`, 'celda-m', texto(R.producciones[ns[0] - 1])] : ['—', 'vacia-m'];
      })])),
  );

  const e = $('gramatica-estado');
  e.className = 'ayuda ' + (R.esLL1 ? 'ok' : 'mal');
  e.textContent = R.esLL1
    ? `Gramática LL(1) sin conflictos: ${R.producciones.length} producciones, ${R.noTerminales.length} no terminales, ${R.terminales.length} terminales. `
      + 'Pasa el cursor sobre una celda de M para ver su producción; "—" es error sintáctico.'
    : `La gramática NO es LL(1): ${R.conflictos.map((c) => `M[${c.noTerminal}, ${c.terminal}]`).join(', ')}`;
  gramaticaLista = true;
}

// ---- Tabla de transición (se lee de docs/tabla_transicion.md) ----
let automataCargado = false;
async function cargarAutomata() {
  if (automataCargado) return;
  const estado = $('automata-estado');
  try {
    const r = await fetch('../docs/tabla_transicion.md');
    if (!r.ok) throw new Error(r.status);
    const texto = (await r.text()).split('## Diagrama')[0];
    const filas = texto.split('\n')
      .filter((l) => l.startsWith('|'))
      .filter((_, i) => i !== 1)                       // quita la fila separadora |---|
      .map((l) => l.slice(1, l.lastIndexOf('|')).split('|').map((c) => c.trim()));

    const tabla = $('tabla-automata');
    tabla.replaceChildren();
    const thead = tabla.createTHead();
    const tbody = tabla.createTBody();
    filas.forEach((celdas, i) => {
      const tr = (i === 0 ? thead : tbody).insertRow();
      celdas.forEach((txt) => {
        const c = document.createElement(i === 0 ? 'th' : 'td');
        c.textContent = txt;
        tr.append(c);
      });
      if (i > 0 && celdas[1]) tr.className = 'acepta';  // fila de un estado de aceptación
    });
    estado.textContent = 'AFD combinado (q0 a q20). Los estados que aceptan están resaltados; "—" = sin transición.';
    automataCargado = true;
  } catch {
    estado.textContent = 'No se pudo cargar docs/tabla_transicion.md. Ejecuta "npm run tabla" y abre la página con "npm run web".';
  }
}
// ---- Arranque: restaura el tema y el último código escrito ----
try {
  const tema = localStorage.getItem('compas-tema');
  if (tema === 'claro' || tema === 'oscuro') raiz.dataset.tema = tema;
  editor.value = localStorage.getItem(CLAVE_CODIGO) ?? '';
} catch { /* sin almacenamiento: se empieza vacío */ }
analizar();
actualizarCursor();
