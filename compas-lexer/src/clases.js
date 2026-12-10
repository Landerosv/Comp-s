// Clases de carácter SIN RegExp: comparaciones directas.
// Cada una recibe un carácter (string) y devuelve boolean.
export const esDigito     = (c) => c >= '0' && c <= '9' && c.length === 1;
export const esDigitoNoCero = (c) => c >= '1' && c <= '9' && c.length === 1;
export const esMinuscula  = (c) => c >= 'a' && c <= 'z' && c.length === 1;
export const esMayuscula  = (c) => c >= 'A' && c <= 'Z' && c.length === 1;
export const esLetra      = (c) => esMinuscula(c) || esMayuscula(c);
export const esNotaBase   = (c) => c >= 'A' && c <= 'G' && c.length === 1;
export const esBlanco     = (c) => c === ' ' || c === '\t' || c === '\r' || c === '\n';
