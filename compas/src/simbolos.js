// Tabla de símbolos de Compás.
//
// Se construye justo después del análisis sintáctico, recorriendo el árbol que
// produjo el parser. Guarda, por cada nombre/declaración del programa, dónde se
// declaró, qué contiene y dónde se usa. NO juzga (no lanza errores): un patrón
// declarado dos veces o un `tocar` sin patrón aparecen como datos; decidir que
// eso es un error es trabajo del análisis semántico, que consumirá esta tabla.

const clave = (categoria, nombre) => `${categoria}:${nombre}`;
const pos = (p) => ({ linea: p.linea, columna: p.columna, inicio: p.inicio, fin: p.fin });

export function construirTablaSimbolos(arbol) {
  const mapa = new Map();      // clave -> símbolo
  const usos = [];             // referencias a patrones, en orden de aparición

  const obtener = (categoria, nombre, ubic, detalle) => {
    const k = clave(categoria, nombre);
    let s = mapa.get(k);
    if (!s) {
      s = { nombre, categoria, ...pos(ubic), declaraciones: [], referencias: [], ...detalle };
      mapa.set(k, s);
    }
    s.declaraciones.push(pos(ubic));
    return s;
  };

  // Recorre las instrucciones de un patrón o de una pista.
  const recorrer = (nodos, ctx) => {
    for (const n of nodos) {
      switch (n.tipo) {
        case 'Nota': ctx.simbolo.notas++; break;
        case 'Silencio': ctx.simbolo.silencios++; break;
        case 'CambioDinamica': ctx.simbolo.cambiosDinamica++; break;
        case 'CambioTempo': ctx.simbolo.cambiosTempo++; break;
        case 'Repetir':
          recorrer(n.hijos, { ...ctx, repeticiones: ctx.repeticiones * n.atributos.veces });
          break;
        case 'Tocar': {
          const a = n.atributos;
          const ref = { ...pos(a.posPatron), pista: ctx.simbolo.nombre,
                        transposicion: a.transposicion ?? 0, repeticiones: ctx.repeticiones };
          usos.push({ nombre: a.patron, ref });
          if (!ctx.simbolo.patrones.includes(a.patron)) ctx.simbolo.patrones.push(a.patron);
          break;
        }
        default: break;          // nodos Error: se ignoran
      }
    }
  };

  for (const n of arbol?.hijos ?? []) {
    const a = n.atributos;
    if (n.tipo === 'DeclTempo') {
      const s = obtener('tempo', 'tempo', n, { valor: a.bpm });
      s.valor = a.bpm;                                  // vale el último
    } else if (n.tipo === 'DeclCompas') {
      const s = obtener('compas', 'compas', n, {});
      s.valor = { numerador: a.numerador, denominador: a.denominador };
    } else if (n.tipo === 'Patron') {
      const s = obtener('patron', a.nombre, a.posNombre, { notas: 0, silencios: 0, cambiosDinamica: 0 });
      recorrer(n.hijos, { simbolo: s, repeticiones: 1 });
    } else if (n.tipo === 'Pista') {
      const s = obtener('pista', a.nombre, a.posNombre,
        { titulo: a.titulo ?? null, patrones: [], cambiosTempo: 0, notas: 0, silencios: 0, cambiosDinamica: 0 });
      recorrer(n.hijos, { simbolo: s, repeticiones: 1 });
    }
  }

  const sinDefinir = [];
  for (const u of usos) {
    const s = mapa.get(clave('patron', u.nombre));
    if (s) s.referencias.push(u.ref);
    else sinDefinir.push({ nombre: u.nombre, ...u.ref });
  }
  return { simbolos: [...mapa.values()], sinDefinir };
}

// Texto corto con el contenido de un símbolo (lo usan la interfaz y la consola).
export function describirSimbolo(s) {
  switch (s.categoria) {
    case 'patron': return `${s.notas} notas, ${s.silencios} silencios, ${s.cambiosDinamica} cambios de dinámica`;
    case 'pista': return (s.titulo ? `título "${s.titulo}", ` : '') + `toca: ${s.patrones.length ? s.patrones.join(', ') : '—'}`;
    case 'tempo': return `${s.valor} bpm`;
    case 'compas': return `${s.valor.numerador}/${s.valor.denominador}`;
    default: return '';
  }
}
