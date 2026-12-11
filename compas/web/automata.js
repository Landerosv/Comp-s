// Pestaña Autómata: dibuja el AFD léxico (q0..q20) y muestra el recorrido que hace para cada lexema
// del código. La traza sale de src/traza.js, que usa la misma δ que el lexer.
import { ARISTAS, ETIQUETA_Q, NUM_ESTADOS, trazarTexto } from '../src/traza.js';
import { T } from '../src/tokens.js';

const SVG = 'http://www.w3.org/2000/svg';
const R = 22;                                    // radio de los estados
const ANCHO = 1000, ALTO = 660;

// Posición de cada estado en el dibujo, agrupados por familia de token.
const POS = {
  0: [80, 320], 20: [80, 150], 19: [80, 490],
  1: [260, 70],                                          // identificadores y reservadas
  2: [260, 170], 3: [420, 120], 4: [580, 170],           // notas
  5: [260, 300], 6: [420, 240], 7: [580, 240],           // enteros y fracciones
  8: [420, 370], 9: [580, 370], 10: [720, 300], 11: [840, 300], 12: [950, 300],   // tempo
  13: [260, 450], 14: [420, 450],                        // cadenas
  15: [260, 530], 16: [420, 530],                        // - y ->
  17: [260, 610], 18: [420, 610],                        // comentarios
};
// Dirección de cada bucle (grados: 0 derecha, -90 arriba, 90 abajo).
const BUCLE = { 1: -90, 5: -90, 7: 0, 9: 90, 13: -90, 18: 0, 19: 0 };
// Etiquetas que no caben en el punto medio de su arista: [x, y, ancla].
const ETIQ_POS = {
  '0>20': [80, 108, 'middle'], '0>19': [72, 410, 'end'], '1>1': [290, 30, 'start'],
  '19>19': [150, 494, 'start'], '13>13': [290, 412, 'start'], '2>4': [470, 186, 'middle'],
};

const esAceptacion = (q) => q in ETIQUETA_Q;
const BLANCO = T.AUX_ESPACIO;
const VISIBLE = { ' ': '␣', '\n': '↵', '\t': '⇥', '\r': '␍' };
const mostrarCar = (c) => VISIBLE[c] ?? c;
const mostrarLexema = (s, max = 22) => {
  const v = [...s].map(mostrarCar).join('');
  return v.length > max ? v.slice(0, max - 1) + '…' : v;
};

function el(nombre, attrs = {}, padre) {
  const e = document.createElementNS(SVG, nombre);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  if (padre) padre.append(e);
  return e;
}

// ---------- Dibujo estático del AFD ----------
function dibujar(svg) {
  svg.setAttribute('viewBox', `0 0 ${ANCHO} ${ALTO}`);
  svg.replaceChildren();
  const defs = el('defs', {}, svg);
  for (const tipo of ['base', 'usada', 'retroceso', 'actual']) {
    const m = el('marker', { id: `flecha-${tipo}`, viewBox: '0 0 10 10', refX: 9, refY: 5,
      markerWidth: 9, markerHeight: 9, markerUnits: 'userSpaceOnUse', orient: 'auto-start-reverse', class: `marca-${tipo}` }, defs);
    el('path', { d: 'M0,0 L10,5 L0,10 z' }, m);
  }

  const capaAristas = el('g', {}, svg);
  const capaEstados = el('g', {}, svg);
  const aristas = new Map();
  const estados = new Map();

  // Flecha de inicio
  el('line', { x1: 22, y1: POS[0][1], x2: POS[0][0] - R - 2, y2: POS[0][1], class: 'arista',
               'marker-end': 'url(#flecha-base)' }, capaAristas);

  for (const { de, a, etiqueta } of ARISTAS) {
    const [x1, y1] = POS[de], [x2, y2] = POS[a];
    const clave = `${de}>${a}`;
    let d, lx, ly, ancla = 'middle';
    if (de === a) {                                     // bucle
      const t = (BUCLE[de] ?? -90) * Math.PI / 180, ab = 0.45;
      const p = (ang, rr) => [x1 + rr * Math.cos(ang), y1 + rr * Math.sin(ang)];
      const [sx, sy] = p(t - ab, R), [ex, ey] = p(t + ab, R);
      const [c1x, c1y] = p(t - 0.75, R + 44), [c2x, c2y] = p(t + 0.75, R + 44);
      d = `M${sx},${sy} C${c1x},${c1y} ${c2x},${c2y} ${ex},${ey}`;
      [lx, ly] = p(t, R + 44);
      if (Math.cos(t) > 0.5) ancla = 'start'; else if (Math.cos(t) < -0.5) ancla = 'end';
      ly += Math.sin(t) < -0.5 ? -4 : Math.sin(t) > 0.5 ? 12 : 4;
    } else {
      const dx = x2 - x1, dy = y2 - y1, L = Math.hypot(dx, dy), ux = dx / L, uy = dy / L;
      d = `M${x1 + ux * R},${y1 + uy * R} L${x2 - ux * (R + 2)},${y2 - uy * (R + 2)}`;
      lx = (x1 + x2) / 2 + uy * 11; ly = (y1 + y2) / 2 - ux * 11 + 4;
    }
    if (ETIQ_POS[clave]) [lx, ly, ancla] = ETIQ_POS[clave];
    const g = el('g', { class: 'arista-g' }, capaAristas);
    const titulo = el('title', {}, g);
    const camino = el('path', { d, class: 'arista', 'marker-end': 'url(#flecha-base)' }, g);
    const texto = el('text', { x: lx, y: ly, class: 'arista-etiq', 'text-anchor': ancla }, g);
    texto.textContent = etiqueta;
    titulo.textContent = `q${de} → q${a} con ${etiqueta}`;
    aristas.set(clave, { g, camino, titulo, base: titulo.textContent });
  }

  for (let q = 0; q < NUM_ESTADOS; q++) {
    const [x, y] = POS[q];
    const g = el('g', { class: 'estado' + (esAceptacion(q) ? ' acepta' : '') }, capaEstados);
    const titulo = el('title', {}, g);
    titulo.textContent = `q${q}` + (esAceptacion(q) ? ` · acepta ${ETIQUETA_Q[q]}` : q === 0 ? ' · inicial' : '');
    el('circle', { cx: x, cy: y, r: R, class: 'circ' }, g);
    if (esAceptacion(q)) el('circle', { cx: x, cy: y, r: R - 4, class: 'circ-int' }, g);
    const t = el('text', { x, y: y + 4, class: 'estado-nombre', 'text-anchor': 'middle' }, g);
    t.textContent = `q${q}`;
    if (esAceptacion(q)) {
      const s = el('text', { x, y: y + R + 13, class: 'estado-token', 'text-anchor': 'middle' }, g);
      s.textContent = ETIQUETA_Q[q];
    }
    estados.set(q, { g, titulo, base: titulo.textContent });
  }
  return { aristas, estados };
}

// ---------- Vista ----------
export function crearVistaAutomata({ onResaltar }) {
  const $ = (id) => document.getElementById(id);
  const svg = $('auto-svg'), selector = $('auto-lexema'), tablaPasos = $('auto-pasos');
  const resumen = $('auto-resumen'), btnPlay = $('auto-reproducir'), chkCursor = $('auto-cursor');
  const { aristas, estados } = dibujar(svg);

  let texto = '', trazas = [], iniciosLinea = [0];
  let actual = -1;            // índice de la traza elegida; -1 = todo el código
  let paso = Infinity;        // hasta qué paso se muestra (para la animación)
  let temporizador = null;

  const posicion = (offset) => {                 // offset -> { linea, columna }
    let lo = 0, hi = iniciosLinea.length - 1;
    while (lo < hi) { const m = (lo + hi + 1) >> 1; if (iniciosLinea[m] <= offset) lo = m; else hi = m - 1; }
    return { linea: lo + 1, columna: [...texto.slice(iniciosLinea[lo], offset)].length + 1 };
  };
  const navegables = () => trazas.map((t, i) => i).filter((i) => trazas[i].tipo !== BLANCO);

  function llenarSelector() {
    const visibles = navegables();
    const opciones = [new Option(`Todo el código (${visibles.length} lexemas)`, '-1')];
    for (const i of visibles) {
      const t = trazas[i], p = posicion(t.inicio);
      opciones.push(new Option(`${p.linea}:${p.columna}   ${mostrarLexema(t.lexema)}   → ${t.tipo}`, String(i)));
    }
    selector.replaceChildren(...opciones);
    if (actual >= trazas.length || (actual >= 0 && trazas[actual].tipo === BLANCO)) actual = -1;
    selector.value = String(actual);
  }

  function limpiar() {
    for (const { g, titulo, base } of aristas.values()) {
      g.setAttribute('class', 'arista-g');
      g.style.removeProperty('--grosor');
      titulo.textContent = base;
    }
    for (const { g, titulo, base } of estados.values()) {
      g.classList.remove('visitado', 'actual', 'final', 'atasco', 'apagado');
      titulo.textContent = base;
    }
  }
  const marcarArista = (de, a, clase) => {
    const ar = aristas.get(`${de}>${a}`);
    if (!ar) return;
    ar.g.classList.add(clase);
    ar.camino.setAttribute('marker-end', `url(#flecha-${clase === 'apagada' ? 'base' : clase})`);
  };

  // Todo el código: grosor = cuántas veces se usó cada transición.
  function pintarTodo() {
    const usoArista = new Map(), usoEstado = new Map();
    const sumar = (m, k) => m.set(k, (m.get(k) ?? 0) + 1);
    for (const t of trazas) {
      sumar(usoEstado, 0);
      for (const p of t.pasos) if (p.hacia !== null) { sumar(usoArista, `${p.desde}>${p.hacia}`); sumar(usoEstado, p.hacia); }
    }
    for (const [clave, ar] of aristas) {
      const n = usoArista.get(clave) ?? 0;
      const [de, a] = clave.split('>');
      if (n) {
        marcarArista(de, a, 'usada');
        ar.g.style.setProperty('--grosor', (1.6 + Math.min(4, Math.log2(n + 1))).toFixed(2));
        ar.titulo.textContent = `${ar.base}: ${n} ${n === 1 ? 'vez' : 'veces'}`;
      } else marcarArista(de, a, 'apagada');
    }
    for (const [q, e] of estados) {
      const n = usoEstado.get(q) ?? 0;
      e.g.classList.add(n ? 'visitado' : 'apagado');
      if (n) e.titulo.textContent = `${e.base} · visitado ${n} ${n === 1 ? 'vez' : 'veces'}`;
    }
    const nEst = usoEstado.size, nAr = usoArista.size;
    const nTok = trazas.filter((t) => t.tipo !== BLANCO && t.tipo !== T.AUX_COMENTARIO).length;
    resumen.replaceChildren(trazas.length
      ? `Todo el código: ${trazas.length} lexemas (${nTok} tokens más espacios y comentarios). `
        + `Recorre ${nEst} de ${NUM_ESTADOS} estados y ${nAr} de ${ARISTAS.length} transiciones; `
        + 'el grosor indica cuántas veces se usó cada una. Elige un lexema o pulsa ▶ Reproducir.'
      : 'Escribe código para ver qué partes del autómata recorre.');
    tablaPasos.replaceChildren();
  }

  // Un lexema: su camino, hasta el paso `paso` (animación) o completo.
  function pintarLexema(t) {
    const hasta = Math.min(paso, t.pasos.length - 1);
    const visitados = new Set([0]);
    let qActual = 0;
    for (let i = 0; i <= hasta; i++) {
      const p = t.pasos[i];
      if (p.hacia === null) { estados.get(p.desde).g.classList.add('atasco'); qActual = p.desde; continue; }
      marcarArista(p.desde, p.hacia, t.aceptado !== null && i > t.aceptado ? 'retroceso' : 'usada');
      visitados.add(p.hacia);
      qActual = p.hacia;
    }
    for (const q of visitados) estados.get(q).g.classList.add('visitado');
    const terminado = hasta >= t.pasos.length - 1;
    if (terminado && t.qFinal !== null) estados.get(t.qFinal).g.classList.add('final');
    if (!terminado || paso === -1) estados.get(paso === -1 ? 0 : qActual).g.classList.add('actual');
    if (hasta >= 0 && t.pasos[hasta].hacia !== null) {
      const p = t.pasos[hasta];
      if (!terminado) aristas.get(`${p.desde}>${p.hacia}`)?.g.classList.add('actual');
    }
    pintarPasos(t, hasta);

    const pos = posicion(t.inicio);
    const lex = `«${mostrarLexema(t.lexema, 40)}» (${pos.linea}:${pos.columna})`;
    let r;
    if (t.aceptado === null) {
      r = `${lex}: '${mostrarCar(t.pasos[0].caracter)}' no tiene transición desde q0 → error léxico (AUX_ERROR). `
        + 'El lexer lo reporta y sigue con el siguiente carácter.';
    } else {
      r = `${lex}: termina en q${t.qFinal}, que acepta ${ETIQUETA_Q[t.qFinal]}`;
      if (t.reservada) r += `; está en la tabla de reservadas → ${t.tipo}`;
      else if (ETIQUETA_Q[t.qFinal] !== t.tipo) r += ` → ${t.tipo}`;
      r += '.';
      if (t.retroceso) r += ` Leyó ${t.retroceso} carácter${t.retroceso === 1 ? '' : 'es'} de más y retrocede a q${t.qFinal} (coincidencia más larga).`;
    }
    resumen.replaceChildren(r);
  }

  function pintarPasos(t, hasta) {
    const cab = ['#', 'Estado', 'Lee', 'Va a', 'Qué pasa'];
    const thead = document.createElement('thead');
    const trh = thead.insertRow();
    for (const c of cab) { const th = document.createElement('th'); th.textContent = c; trh.append(th); }
    const tbody = document.createElement('tbody');
    t.pasos.forEach((p, i) => {
      const tr = tbody.insertRow();
      let que, clase = '';
      if (p.hacia === null) { que = 'sin transición: se detiene'; clase = 'p-atasco'; }
      else if (t.aceptado !== null && i > t.aceptado) { que = 'leído de más (se devolverá)'; clase = 'p-retroceso'; }
      else if (esAceptacion(p.hacia)) { que = `estado de aceptación (${ETIQUETA_Q[p.hacia]})`; clase = i === t.aceptado ? 'p-final' : 'p-acepta'; }
      else que = 'sigue leyendo';
      if (i > hasta) clase += ' p-pendiente';
      if (i === hasta && paso !== Infinity) clase += ' p-actual';
      tr.className = clase;
      for (const v of [i + 1, `q${p.desde}`, `'${mostrarCar(p.caracter)}'`, p.hacia === null ? '—' : `q${p.hacia}`, que]) {
        const td = tr.insertCell(); td.textContent = v;
      }
    });
    if (t.aceptado !== null) {
      const tr = tbody.insertRow();
      tr.className = 'p-resultado';
      const td = tr.insertCell();
      td.colSpan = cab.length;
      td.textContent = `Resultado: «${mostrarLexema(t.lexema, 40)}» → ${t.tipo}` + (t.retroceso ? ` (retroceso de ${t.retroceso})` : '');
    }
    tablaPasos.replaceChildren(thead, tbody);
    // Desplaza solo la caja de la tabla (scrollIntoView movería también el panel y escondería los controles).
    const fila = tablaPasos.querySelector('.p-actual'), caja = tablaPasos.parentElement;
    if (fila) {
      const rc = caja.getBoundingClientRect(), rf = fila.getBoundingClientRect();
      if (rf.top < rc.top + 28 || rf.bottom > rc.bottom) caja.scrollTop += rf.top - rc.top - caja.clientHeight / 2;
    }
  }

  function pintar() {
    limpiar();
    svg.classList.toggle('modo-todo', actual === -1);
    if (actual === -1) { pintarTodo(); onResaltar(null); }
    else { pintarLexema(trazas[actual]); onResaltar(trazas[actual]); }
  }

  function elegir(i, desdeAnimacion = false) {
    if (!desdeAnimacion) detener();
    actual = i;
    if (!desdeAnimacion) paso = Infinity;
    selector.value = String(i);
    pintar();
  }
  function mover(delta) {
    const lista = navegables();
    if (!lista.length) return;
    const k = lista.indexOf(actual);
    const j = k === -1 ? (delta > 0 ? 0 : lista.length - 1) : Math.min(lista.length - 1, Math.max(0, k + delta));
    elegir(lista[j]);
  }

  // ---------- Animación: carácter por carácter, y luego el siguiente lexema ----------
  function detener() {
    clearTimeout(temporizador);
    temporizador = null;
    btnPlay.textContent = '▶ Reproducir';
    if (paso !== Infinity) { paso = Infinity; if (actual >= 0) pintar(); }
  }
  function tic() {
    const t = trazas[actual];
    if (paso < t.pasos.length - 1) {
      paso++;
      pintar();
      temporizador = setTimeout(tic, 550);
      return;
    }
    const lista = navegables(), k = lista.indexOf(actual);
    if (k === -1 || k === lista.length - 1) { detener(); return; }
    temporizador = setTimeout(() => { paso = -1; elegir(lista[k + 1], true); temporizador = setTimeout(tic, 500); }, 900);
  }
  function reproducir() {
    if (temporizador) { detener(); return; }
    const lista = navegables();
    if (!lista.length) return;
    if (actual === -1) actual = lista[0];
    btnPlay.textContent = '⏸ Pausa';
    paso = -1;
    elegir(actual, true);
    temporizador = setTimeout(tic, 500);
  }

  selector.addEventListener('change', () => elegir(Number(selector.value)));
  $('auto-anterior').addEventListener('click', () => mover(-1));
  $('auto-siguiente').addEventListener('click', () => mover(1));
  btnPlay.addEventListener('click', reproducir);

  // Ampliar: el diagrama ocupa toda la ventana (Esc o el mismo botón lo regresan).
  const caja = document.querySelector('.auto-diagrama'), btnAmpliar = $('auto-ampliar');
  const ampliar = (si) => {
    caja.classList.toggle('ampliado', si);
    btnAmpliar.textContent = si ? '✕ Cerrar' : '⛶ Ampliar';
    btnAmpliar.setAttribute('aria-pressed', String(si));
  };
  btnAmpliar.addEventListener('click', () => ampliar(!caja.classList.contains('ampliado')));
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && caja.classList.contains('ampliado')) ampliar(false); });

  return {
    // Se llama cada vez que cambia el código.
    actualizar(nuevo) {
      if (nuevo === texto && trazas.length) return;
      detener();
      texto = nuevo;
      trazas = trazarTexto(texto);
      iniciosLinea = [0];
      for (let i = 0; i < texto.length; i++) if (texto[i] === '\n') iniciosLinea.push(i + 1);
      llenarSelector();
    },
    mostrar() { pintar(); },
    ocultar() { detener(); onResaltar(null); },
    // Elige el lexema que está bajo el cursor del editor.
    seguirCursor(offset) {
      if (!chkCursor.checked || temporizador) return;
      let i = trazas.findIndex((t) => t.inicio <= offset && offset < t.fin);
      if (i === -1 || trazas[i].tipo === BLANCO) {
        const previo = trazas.findIndex((t) => t.fin === offset && t.tipo !== BLANCO);
        if (previo !== -1) i = previo; else return;
      }
      if (i !== actual) elegir(i);
    },
  };
}
