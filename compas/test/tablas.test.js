import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CATALOGO, ACCION, T } from '../src/index.js';

// ---------- Tabla de tokens: catálogo del lenguaje ----------
test('la tabla de tokens tiene cada tipo de token una vez, con patrón, ejemplo, acción y descripción', () => {
  const tipos = Object.values(T).filter((t) => t !== T.TK_FNA);
  assert.deepEqual(CATALOGO.map((c) => c.token).sort(), [...tipos].sort());
  for (const c of CATALOGO) {
    for (const campo of ['categoria', 'patron', 'ejemplo', 'accion', 'descripcion']) assert.ok(c[campo], `${c.token} sin ${campo}`);
    assert.equal(c.accion, ACCION[c.token]);
  }
  assert.equal(CATALOGO.find((c) => c.token === 'LIT_TEMPO').patron, '[1-9][0-9]*(\\.[0-9]+)?bpm');
});
