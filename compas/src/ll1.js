// Análisis de una gramática: anulables, FIRST, FOLLOW, tabla predictiva M[A, a] y verificación LL(1).
export const EPS = 'ε';

export function analizarGramatica({ inicio, fin, reglas }, { terminalesValidos = null } = {}) {
  const noTerminales = Object.keys(reglas);
  const esNT = (s) => Object.hasOwn(reglas, s);

  // ---- 1. Validación: atrapa typos antes de que den resultados raros ----
  if (!esNT(inicio)) throw new Error(`El símbolo inicial "${inicio}" no tiene regla`);
  const terminales = [];                         // en orden de aparición (para ordenar las columnas)
  for (const [A, alts] of Object.entries(reglas)) {
    if (terminalesValidos?.has(A)) throw new Error(`El no terminal "${A}" tiene el mismo nombre que un token`);
    for (const alt of alts) for (const s of alt) {
      if (s === undefined) throw new Error(`Regla ${A}: hay un símbolo undefined (¿T.XXX mal escrito?)`);
      if (esNT(s)) continue;
      if (terminalesValidos && !terminalesValidos.has(s))
        throw new Error(`Regla ${A}: "${s}" no es un no terminal ni un token del lexer (¿typo?)`);
      if (!terminales.includes(s)) terminales.push(s);
    }
  }
  if (!terminales.includes(fin)) terminales.push(fin);

  // Producciones numeradas P1, P2, ... en el orden en que están escritas.
  const producciones = [];
  for (const [izq, alts] of Object.entries(reglas))
    for (const der of alts) producciones.push({ n: producciones.length + 1, izq, der });

  // ---- 2. FIRST (punto fijo) ----
  const FIRST = new Map(noTerminales.map((A) => [A, new Set()]));
  const primerosDe = (secuencia) => {            // FIRST de una cadena de símbolos
    const r = new Set();
    for (const s of secuencia) {
      const f = esNT(s) ? FIRST.get(s) : new Set([s]);
      for (const x of f) if (x !== EPS) r.add(x);
      if (!f.has(EPS)) return r;                 // este símbolo no desaparece: ahí termina
    }
    r.add(EPS);                                  // toda la cadena puede ser vacía
    return r;
  };
  for (let cambio = true; cambio; ) {
    cambio = false;
    for (const { izq, der } of producciones)
      for (const x of primerosDe(der))
        if (!FIRST.get(izq).has(x)) { FIRST.get(izq).add(x); cambio = true; }
  }
  const anulables = new Set(noTerminales.filter((A) => FIRST.get(A).has(EPS)));

  // ---- 3. FOLLOW (punto fijo): reglas FW1, FW2 y FW3 de la guía ----
  const FOLLOW = new Map(noTerminales.map((A) => [A, new Set()]));
  FOLLOW.get(inicio).add(fin);                                           // FW1
  for (let cambio = true; cambio; ) {
    cambio = false;
    const agregar = (B, x) => { if (!FOLLOW.get(B).has(x)) { FOLLOW.get(B).add(x); cambio = true; } };
    for (const { izq, der } of producciones)
      der.forEach((B, i) => {
        if (!esNT(B)) return;
        const f = primerosDe(der.slice(i + 1));
        for (const x of f) if (x !== EPS) agregar(B, x);                 // FW2
        if (f.has(EPS)) for (const x of FOLLOW.get(izq)) agregar(B, x);  // FW3
      });
  }

  // ---- 4. Tabla predictiva M[A, a] y conflictos ----
  const tabla = new Map(noTerminales.map((A) => [A, new Map()]));
  const poner = (A, a, n) => { const fila = tabla.get(A); fila.set(a, [...(fila.get(a) ?? []), n]); };
  for (const p of producciones) {
    const f = primerosDe(p.der);
    for (const a of f) if (a !== EPS) poner(p.izq, a, p.n);
    if (f.has(EPS)) for (const a of FOLLOW.get(p.izq)) poner(p.izq, a, p.n);
  }
  const conflictos = [];
  for (const [A, fila] of tabla)
    for (const [a, ns] of fila) if (ns.length > 1) conflictos.push({ noTerminal: A, terminal: a, producciones: ns });

  // ---- 5. Extras de diagnóstico ----
  const alcanzables = new Set([inicio]);
  for (let cambio = true; cambio; ) {
    cambio = false;
    for (const { izq, der } of producciones)
      if (alcanzables.has(izq)) for (const s of der)
        if (esNT(s) && !alcanzables.has(s)) { alcanzables.add(s); cambio = true; }
  }
  const inalcanzables = noTerminales.filter((A) => !alcanzables.has(A));

  return { noTerminales, terminales, producciones, anulables, FIRST, FOLLOW, tabla,
           conflictos, esLL1: conflictos.length === 0, inalcanzables };
}
