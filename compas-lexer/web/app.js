// Interfaz web del lexer. Usa los mismos módulos que la línea de comandos.
import { tokenizar } from '../src/index.js';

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

// Pinta el texto usando los tokens del lexer; los huecos son espacios o comentarios.
function pintar(texto, tokens) {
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
    poner(t.lexema, 'h-' + categoria(t.tipo));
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

function celda(texto, clase) {
  const td = document.createElement('td');
  td.textContent = texto;            // textContent: el lexema nunca se interpreta como HTML
  if (clase) td.className = clase;
  return td;
}

function analizar() {
  numerarLineas();
  const { tokens, errores } = tokenizar(editor.value);
  pintar(editor.value, tokens);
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
  sinErrores.hidden = errores.length > 0;
  contErrores.textContent = errores.length || '';

  const n = tokens.length - 1;       // sin contar TK_FNA
  resumen.textContent = `${n} tokens · ${errores.length} errores`;
  resumen.className = errores.length ? 'mal' : '';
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
}
pestanas.forEach((b) => b.addEventListener('click', () => activar(b)));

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
