// Palabras reservadas mal escritas: ¿a qué reservada se parece un identificador?
import { RESERVADAS } from './tokens.js';

export function distancia(a, b) {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      const costo = a[i - 1] === b[j - 1] ? 0 : 1;
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + costo);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1])
        d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);              // dos letras intercambiadas
    }
  }
  return d[a.length][b.length];
}

// Devuelve { palabra, tipo } de la reservada más parecida al lexema, o null si ninguna se parece.
export function reservadaParecida(lexema) {
  let mejor = null;
  for (const [palabra, tipo] of RESERVADAS) {
    if (lexema === palabra) return null;
    const cortada = lexema.length >= 3 && palabra.startsWith(lexema);
    const d = cortada ? palabra.length - lexema.length : distancia(lexema, palabra);
    const limite = palabra.length <= 5 ? 1 : 2;
    if ((cortada || d <= limite) && (!mejor || d < mejor.d)) mejor = { palabra, tipo, d };
  }
  return mejor && { palabra: mejor.palabra, tipo: mejor.tipo };
}
