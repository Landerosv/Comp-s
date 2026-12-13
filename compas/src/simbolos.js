// Tabla de símbolos de Compás.
//
// Es el resultado del análisis sintáctico y la entrada del semántico. Guarda cada NOMBRE del
// programa con sus atributos:
//
//   Nombre | Tipo | Valor | Ámbito | Renglón | Columna
//
// Qué nombres hay en Compás:
//   - patrones   `patron melodia { ... }`   tipo patrón, valor = duración total
//   - pistas     `pista piano "Intro" { }`  tipo pista,  valor = título
//   - tempo      `tempo = 120bpm;`          tipo tempo (bpm)
//   - compas     `compas = 4/4;`            tipo compás
//
// Ámbitos: el global y uno por cada pista. Un `tempo = ...` dentro de una pista declara un
// tempo LOCAL de esa pista, que oculta al global solo ahí. Por eso `buscar` revisa primero el
// ámbito actual y, si no encuentra el nombre, el global.
//
// La tabla solo REGISTRA; no juzga. Un nombre declarado dos veces en el mismo ámbito conserva
// su primera declaración y la segunda va a `redeclaraciones`; un `tocar` de un nombre que no
// está en la tabla va a `sinDefinir`. Decidir que eso es un error le toca al semántico.

export const AMBITO_GLOBAL = 'global';

const pos = (p) => ({ renglon: p.linea, columna: p.columna, inicio: p.inicio, fin: p.fin });
// Posición solo de la palabra con que empieza un nodo (p. ej. `tempo` en `tempo = 120bpm;`).
const posPalabra = (nodo, palabra) => ({ renglon: nodo.linea, columna: nodo.columna,
  inicio: nodo.inicio, fin: nodo.inicio + palabra.length });

// ---------- Fracciones (duraciones) ----------
const mcd = (a, b) => (b === 0 ? a : mcd(b, a % b));
function sumar(a, b) {
  const n = a.numerador * b.denominador + b.numerador * a.denominador;
  const d = a.denominador * b.denominador;
  const m = mcd(n, d);
  return { numerador: n / m, denominador: d / m };
}
const fraccionATexto = (f) => (f.denominador === 1 ? String(f.numerador) : `${f.numerador}/${f.denominador}`);

// ---------- La tabla ----------
export function construirTablaSimbolos(arbol) {
  const tabla = new Map();        // "ámbito::nombre" -> símbolo
  const usos = [];                // cada `tocar`: el semántico los usa para revisar referencias
  const clave = (ambito, nombre) => `${ambito}::${nombre}`;

  // insertar: si el nombre ya existe EN ESE ÁMBITO, se anota como redeclaración y se conserva el primero.
  function insertar(simbolo) {
    const previo = tabla.get(clave(simbolo.ambito, simbolo.nombre));
    if (previo) {
      previo.redeclaraciones.push({ tipo: simbolo.tipo, renglon: simbolo.renglon, columna: simbolo.columna,
                                    inicio: simbolo.inicio, fin: simbolo.fin });
      return previo;
    }
    simbolo.numero = tabla.size + 1;
    simbolo.redeclaraciones = [];
    tabla.set(clave(simbolo.ambito, simbolo.nombre), simbolo);
    return simbolo;
  }

  // tempo y compas: la primera asignación en un ámbito declara el símbolo; las siguientes en el
  // mismo ámbito solo actualizan su valor (vale la última).
  function asignar(nombre, tipo, ubic, ambito, valor, atributos) {
    const s = tabla.get(clave(ambito, nombre));
    if (s) { s.valor = valor; s.atributos = atributos; return; }
    insertar({ nombre, tipo, valor, ambito, ...ubic, atributos });
  }

  // Recorre las instrucciones de una pista (los `repetir` no abren ámbito: no declaran nombres).
  function recorrerPista(nodos, ambito, repeticiones) {
    for (const n of nodos) {
      const a = n.atributos;
      if (n.tipo === 'Repetir') recorrerPista(n.hijos, ambito, repeticiones * a.veces);
      else if (n.tipo === 'Tocar') {
        usos.push({ nombre: a.patron, ambito, ...pos(a.posPatron), transposicion: a.transposicion ?? 0, repeticiones });
      } else if (n.tipo === 'CambioTempo') {
        const valor = a.hasta === null ? `${a.desde}` : `${a.desde} → ${a.hasta}`;
        asignar('tempo', 'tempo (bpm)', posPalabra(n, 'tempo'), ambito, valor, { bpm: a.desde, hasta: a.hasta });
      }                                                    // nodos Error: se ignoran
    }
  }

  for (const n of arbol?.hijos ?? []) {
    const a = n.atributos;
    if (n.tipo === 'DeclTempo') {
      asignar('tempo', 'tempo (bpm)', posPalabra(n, 'tempo'), AMBITO_GLOBAL, `${a.bpm}`, { bpm: a.bpm });
    } else if (n.tipo === 'DeclCompas') {
      const f = { numerador: a.numerador, denominador: a.denominador };
      asignar('compas', 'compás', posPalabra(n, 'compas'), AMBITO_GLOBAL, `${f.numerador}/${f.denominador}`, f);
    } else if (n.tipo === 'Patron') {
      const eventos = n.hijos.filter((h) => h.tipo === 'Nota' || h.tipo === 'Silencio');
      const duracion = eventos.reduce((total, h) => sumar(total, h.atributos.duracion), { numerador: 0, denominador: 1 });
      insertar({ nombre: a.nombre, tipo: 'patrón', valor: `duración ${fraccionATexto(duracion)}`,
                 ambito: AMBITO_GLOBAL, ...pos(a.posNombre), atributos: { eventos: eventos.length, duracion } });
    } else if (n.tipo === 'Pista') {
      insertar({ nombre: a.nombre, tipo: 'pista', valor: a.titulo === null ? '—' : `"${a.titulo}"`,
                 ambito: AMBITO_GLOBAL, ...pos(a.posNombre), atributos: { titulo: a.titulo } });
      recorrerPista(n.hijos, `pista ${a.nombre}`, 1);
    }
  }

  const resultado = { simbolos: [...tabla.values()], usos, sinDefinir: [] };
  resultado.sinDefinir = usos.filter((u) => !buscarSimbolo(resultado, u.nombre, u.ambito));
  return resultado;
}

// buscar(tabla, nombre, ámbito): primero en el ámbito indicado y, si no está, en el global.
export function buscarSimbolo(t, nombre, ambito = AMBITO_GLOBAL) {
  const en = (amb) => t.simbolos.find((s) => s.nombre === nombre && s.ambito === amb);
  return en(ambito) ?? (ambito === AMBITO_GLOBAL ? null : en(AMBITO_GLOBAL)) ?? null;
}
