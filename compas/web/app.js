// Interfaz web de Compás (léxico + sintáctico). Usa los mismos módulos que la línea de comandos.
import { analizar as analizarTodo, describirSimbolo } from '../src/index.js';
import { GRAMATICA } from '../src/gramatica.js';
import { analizarGramatica, EPS } from '../src/ll1.js';
import { T } from '../src/tokens.js';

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
function pintar(texto, tokens, marcas) {
  const frag = document.createDocumentFragment();
  const poner = (t, clase) => {
    if (!t) return;
    if (!clase) { frag.append(t); return; }
    const s = document.createElement('span');
    s.className = clase;
    s.textContent = t;                 // textContent: nunca se interpreta como HTML
    frag.append(s);
  };
  function hueco(s) {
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
    hueco(texto.slice(pos, t.inicio));
    poner(t.lexema, 'h-' + categoria(t.tipo) + (marcas.has(t.inicio) ? ' h-sint' : ''));
    pos = t.fin;
  }
  hueco(texto.slice(pos));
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

function seleccionar(t) {
  editor.focus();
  editor.setSelectionRange(t.inicio, t.fin);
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
  if (esError) el.classList.add('nodo-error');
  return el;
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
function mostrarSimbolos(tabla) {
  const t = $('tabla-simbolos');
  t.replaceChildren();
  const cab = document.createElement('tr');
  for (const h of ['Nombre', 'Categoría', 'Declarado', 'Detalle', 'Usos', 'Estado']) {
    const th = document.createElement('th'); th.textContent = h; cab.append(th);
  }
  const thead = document.createElement('thead'); thead.append(cab); t.append(thead);
  const tb = document.createElement('tbody');
  for (const s of tabla.simbolos) {
    const n = s.declaraciones.length;
    const usos = s.referencias.map((r) => `${r.linea}:${r.columna}${r.repeticiones > 1 ? ' ×' + r.repeticiones : ''}`).join(', ');
    const tr = document.createElement('tr');
    tr.append(
      celda(s.nombre, 'cat-id'), celda(s.categoria),
      celda(s.declaraciones.map((d) => `${d.linea}:${d.columna}`).join(', ')),
      celda(describirSimbolo(s)), celda(usos || '—'),
      celda(n > 1 ? `redeclarado (${n} veces)` : 'ok', n > 1 ? 'aviso' : ''),
    );
    tr.addEventListener('click', () => seleccionar(s));
    tb.append(tr);
  }
  t.append(tb);

  const lista = $('sin-definir');
  lista.replaceChildren();
  for (const u of tabla.sinDefinir) {
    const li = document.createElement('li');
    li.textContent = `${u.linea}:${u.columna} — la pista '${u.pista}' toca '${u.nombre}', que no está definido`;
    li.addEventListener('click', () => seleccionar(u));
    lista.append(li);
  }
  $('sin-definir-caja').hidden = tabla.sinDefinir.length === 0;
  const k = tabla.simbolos.length;
  $('simbolos-estado').textContent = k
    ? `${k} símbolo${k === 1 ? '' : 's'} en la tabla.` : 'La tabla está vacía: el programa no declara nada.';
}

function analizar() {
  numerarLineas();
  const r = analizarTodo(editor.value);
  const { tokens, arbol, completo } = r;
  const errores = r.erroresLexicos;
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
      celda(mostrarValor(t.valor)),
    );
    tr.addEventListener('click', () => seleccionar(t));
    cuerpo.append(tr);
  }

  // Los mensajes de error van en el mismo orden que los tokens AUX_ERROR.
  const tokensError = tokens.filter((t) => t.tipo === 'AUX_ERROR');
  listaErrores.replaceChildren();
  errores.forEach((mensaje, i) => {
    const li = document.createElement('li');
    li.textContent = mensaje;
    li.addEventListener('click', () => seleccionar(tokensError[i]));
    listaErrores.append(li);
  });
  cajaErrores.hidden = errores.length === 0;

  // Errores sintácticos: cada detalle trae su posición (inicio/fin) para seleccionarlo en el código.
  listaErroresSint.replaceChildren();
  erroresSint.forEach((mensaje, i) => {
    const li = document.createElement('li');
    li.textContent = mensaje;
    li.addEventListener('click', () => seleccionar(detalles[i]));
    listaErroresSint.append(li);
  });
  cajaErroresSint.hidden = erroresSint.length === 0;

  const total = errores.length + erroresSint.length;
  sinErrores.hidden = total > 0;
  contErrores.textContent = total || '';

  // Árbol sintáctico
  contenedorArbol.replaceChildren();
  if (arbol) {
    contenedorArbol.append(nodoDOM(arbol));
    const nErr = contarNodosError(arbol);
    estadoSintaxis.textContent = completo
      ? `Árbol completo: ${arbol.hijos.length} declaraciones, sin errores sintácticos.`
      : `Árbol parcial: ${nErr} nodo${nErr === 1 ? '' : 's'} Error donde se descartaron tokens al recuperarse.`;
  } else {
    estadoSintaxis.textContent = 'No se pudo construir el árbol.';
  }

  mostrarEntradaParser(tokens);
  mostrarSimbolos(r.tablaSimbolos);

  const n = tokens.length - 1;       // sin contar TK_FNA
  resumen.textContent = `${n} tokens · ${errores.length} errores léxicos · ${erroresSint.length} sintácticos`;
  resumen.className = total ? 'mal' : '';
}

editor.addEventListener('input', analizar);
$('btn-limpiar').addEventListener('click', () => { editor.value = ''; analizar(); editor.focus(); });
$('btn-ejemplo').addEventListener('click', async () => {
  try {
    const r = await fetch('../ejemplos/pieza.compas');
    if (!r.ok) throw new Error(r.status);
    editor.value = await r.text();
  } catch (e) {
    resumen.textContent = 'No se pudo cargar el ejemplo (¿abriste la página con el servidor?)';
    resumen.className = 'mal';
    return;
  }
  analizar();
});

// ---- Pestañas ----
const pestanas = document.querySelectorAll('[role="tab"]');
const paneles = document.querySelectorAll('[role="tabpanel"]');

function activar(boton) {
  pestanas.forEach((b) => {
    const activa = b === boton;
    b.classList.toggle('activa', activa);
    b.setAttribute('aria-selected', String(activa));
  });
  paneles.forEach((p) => { p.hidden = p.id !== boton.getAttribute('aria-controls'); });
  if (boton.id === 'tab-automata') cargarAutomata();
  if (boton.id === 'tab-gramatica') cargarGramatica();
}
pestanas.forEach((b) => b.addEventListener('click', () => activar(b)));

$('btn-expandir').addEventListener('click', () => contenedorArbol.querySelectorAll('details').forEach((d) => { d.open = true; }));
$('btn-contraer').addEventListener('click', () => contenedorArbol.querySelectorAll('details').forEach((d, i) => { d.open = i === 0; }));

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
analizar();
