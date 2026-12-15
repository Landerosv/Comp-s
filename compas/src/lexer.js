import { T } from './tokens.js';
import { E, ACEPTACION, transicion } from './automata.js';
import { TablaSimbolos } from './simbolos.js';
import { reservadaParecida } from './sugerencias.js';

// Lee el carácter COMPLETO en pos (un emoji ocupa 2 unidades UTF-16).
function caracterEn(texto, pos) {
  return String.fromCodePoint(texto.codePointAt(pos));
}

// Calcula el valor semántico del lexema (la fase sintáctica lo usará).
function calcularValor(tipo, lexema) {
  switch (tipo) {
    case T.LIT_ENTERO: return Number(lexema);
    case T.LIT_TEMPO:  return Number(lexema.slice(0, -3)); // quita "bpm"
    case T.LIT_FRACCION: {
      const [n, d] = lexema.split('/');
      return { numerador: Number(n), denominador: Number(d) };
    }
    case T.LIT_CADENA: return lexema.slice(1, -1);
    default: return null;
  }
}

// Devuelve los tokens, los errores léxicos y la tabla de símbolos que crea esta fase:
// cada lexema distinto se inserta en la tabla; el token ID guarda en `simbolo` el número de su fila.
export function tokenizar(texto) {
  const tokens = [];
  const errores = [];
  const tablaSimbolos = new TablaSimbolos();
  let pos = 0;
  let linea = 1, columna = 1;   // posición del PRÓXIMO carácter por consumir

  // Avanza línea/columna sobre un lexema ya decidido (nunca durante la exploración).
  function avanzar(desde, hasta) {
    for (let i = desde; i < hasta; ) {
      const c = caracterEn(texto, i);
      if (c === '\n') { linea++; columna = 1; } else { columna++; }
      i += c.length;
    }
  }

  while (pos < texto.length) {
    const inicio = pos;
    let estado = E.INICIO;
    let ultimo = null;                       // {tipo, fin} del último estado de aceptación

    // Exploración: avanza mientras haya transición.
    while (pos < texto.length) {
      const c = caracterEn(texto, pos);
      const sig = transicion(estado, c);
      if (sig === undefined) break;
      estado = sig;
      pos += c.length;
      if (ACEPTACION.has(estado)) ultimo = { tipo: ACEPTACION.get(estado), fin: pos };
    }

    const l0 = linea, c0 = columna;
    if (ultimo) {
      pos = ultimo.fin;                      // RETROCESO al último estado de aceptación
      let tipo = ultimo.tipo;
      const lexema = texto.slice(inicio, pos);
      // Todo lexema se consulta en la tabla de símbolos y se inserta si no estaba. Con forma de
      // identificador, la fila dice si es una palabra reservada (se devuelve su token) o un identificador.
      let fila = null;
      if (tipo !== T.AUX_ESPACIO && tipo !== T.AUX_COMENTARIO) {
        fila = tablaSimbolos.consultar({ tipo, lexema, linea: l0, columna: c0, inicio, fin: pos });
        if (tipo === T.ID) tipo = fila.token;
      }
      avanzar(inicio, pos);
      if (tipo !== T.AUX_ESPACIO && tipo !== T.AUX_COMENTARIO) {
        const token = { tipo, lexema, linea: l0, columna: c0, inicio, fin: pos, valor: calcularValor(tipo, lexema) };
        if (tipo === T.ID) {
          token.simbolo = fila.numero;                               // apunta a su fila
          // ¿Se parece a una reservada (compsa ~ compas)? Solo se anota: si es un error lo decide el
          // sintáctico, porque `compsa` también podría ser un nombre válido.
          const parecida = reservadaParecida(lexema);
          if (parecida) token.parecida = parecida;
        }
        tokens.push(token);
      }
    } else {
      // Ningún patrón reconoce este carácter: error y seguir con el siguiente.
      const lexema = caracterEn(texto, inicio);
      pos = inicio + lexema.length;
      avanzar(inicio, pos);
      tokens.push({ tipo: T.AUX_ERROR, lexema, linea: l0, columna: c0, inicio, fin: pos, valor: null });
      errores.push(`Error léxico (línea ${l0}, columna ${c0}): símbolo inesperado '${lexema}'`);
    }
  }

  tokens.push({ tipo: T.TK_FNA, lexema: '', linea, columna, inicio: texto.length, fin: texto.length, valor: null });
  return { tokens, errores, tablaSimbolos };
}
