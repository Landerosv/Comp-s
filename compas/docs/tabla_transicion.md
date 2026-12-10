# AFD combinado de Compás: tabla de transición

Generada automáticamente desde `src/automata.js` (`node tabla.mjs`). Numeración q0 a q20 del AFD 9.
Una celda con `—` significa que no hay transición: el autómata se detiene (estado de error implícito, no dibujado).

| Estado | Acepta | b | p | m | otra a-z, _ | A-G | H-Z | 0 | 1-9 | # | . | / | " | - | > | espacio, \t, \r | \n | + = < { } ( ) , ; | otro |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| → q0 |  | q1 | q1 | q1 | q1 | q2 | — | — | q5 | — | — | q17 | q13 | q15 | q20 | q19 | q19 | q20 | — |
| q1 | ID / PR | q1 | q1 | q1 | q1 | q1 | q1 | q1 | q1 | — | — | — | — | — | — | — | — | — | — |
| q2 |  | q3 | — | — | — | — | — | q4 | q4 | q3 | — | — | — | — | — | — | — | — | — |
| q3 |  | — | — | — | — | — | — | q4 | q4 | — | — | — | — | — | — | — | — | — | — |
| q4 | LIT_NOTA | — | — | — | — | — | — | — | — | — | — | — | — | — | — | — | — | — | — |
| q5 | LIT_ENTERO | q10 | — | — | — | — | — | q5 | q5 | — | q8 | q6 | — | — | — | — | — | — | — |
| q6 |  | — | — | — | — | — | — | — | q7 | — | — | — | — | — | — | — | — | — | — |
| q7 | LIT_FRACCION | — | — | — | — | — | — | q7 | q7 | — | — | — | — | — | — | — | — | — | — |
| q8 |  | — | — | — | — | — | — | q9 | q9 | — | — | — | — | — | — | — | — | — | — |
| q9 |  | q10 | — | — | — | — | — | q9 | q9 | — | — | — | — | — | — | — | — | — | — |
| q10 |  | — | q11 | — | — | — | — | — | — | — | — | — | — | — | — | — | — | — | — |
| q11 |  | — | — | q12 | — | — | — | — | — | — | — | — | — | — | — | — | — | — | — |
| q12 | LIT_TEMPO | — | — | — | — | — | — | — | — | — | — | — | — | — | — | — | — | — | — |
| q13 |  | q13 | q13 | q13 | q13 | q13 | q13 | q13 | q13 | q13 | q13 | q13 | q14 | q13 | q13 | q13 | — | q13 | q13 |
| q14 | LIT_CADENA | — | — | — | — | — | — | — | — | — | — | — | — | — | — | — | — | — | — |
| q15 | OP_MENOS | — | — | — | — | — | — | — | — | — | — | — | — | — | q16 | — | — | — | — |
| q16 | OP_FLECHA | — | — | — | — | — | — | — | — | — | — | — | — | — | — | — | — | — | — |
| q17 |  | — | — | — | — | — | — | — | — | — | — | q18 | — | — | — | — | — | — | — |
| q18 | AUX_COMENTARIO | q18 | q18 | q18 | q18 | q18 | q18 | q18 | q18 | q18 | q18 | q18 | q18 | q18 | q18 | q18 | — | q18 | q18 |
| q19 | AUX_ESPACIO | — | — | — | — | — | — | — | — | — | — | — | — | — | — | q19 | q19 | — | — |
| q20 | OP / DEL (1 car.) | — | — | — | — | — | — | — | — | — | — | — | — | — | — | — | — | — | — |

## Diagrama (Mermaid)

Pégalo en https://mermaid.live o en cualquier visor de Mermaid. Doble círculo = estado de aceptación.

```mermaid
flowchart LR
  inicio(( )) --> q0
  q0((q0))
  q1(((q1<br/>ID / PR)))
  q2((q2))
  q3((q3))
  q4(((q4<br/>LIT_NOTA)))
  q5(((q5<br/>LIT_ENTERO)))
  q6((q6))
  q7(((q7<br/>LIT_FRACCION)))
  q8((q8))
  q9((q9))
  q10((q10))
  q11((q11))
  q12(((q12<br/>LIT_TEMPO)))
  q13((q13))
  q14(((q14<br/>LIT_CADENA)))
  q15(((q15<br/>OP_MENOS)))
  q16(((q16<br/>OP_FLECHA)))
  q17((q17))
  q18(((q18<br/>AUX_COMENTARIO)))
  q19(((q19<br/>AUX_ESPACIO)))
  q20(((q20<br/>OP / DEL (1 car.))))
  q0 -->|"_, a-z"| q1
  q0 -->|"A-G"| q2
  q0 -->|"1-9"| q5
  q0 -->|"/"| q17
  q0 -->|"#quot;"| q13
  q0 -->|"-"| q15
  q0 -->|"(, ), +, ,, ;, #lt;, =, #gt;, {, }"| q20
  q0 -->|"\t, \n, \r, espacio"| q19
  q1 -->|"0-9, A-Z, _, a-z"| q1
  q2 -->|"#, b"| q3
  q2 -->|"0-9"| q4
  q3 -->|"0-9"| q4
  q5 -->|"b"| q10
  q5 -->|"0-9"| q5
  q5 -->|"."| q8
  q5 -->|"/"| q6
  q6 -->|"1-9"| q7
  q7 -->|"0-9"| q7
  q8 -->|"0-9"| q9
  q9 -->|"b"| q10
  q9 -->|"0-9"| q9
  q10 -->|"p"| q11
  q11 -->|"m"| q12
  q13 -->|"cualquiera menos #quot; y \n"| q13
  q13 -->|"#quot;"| q14
  q15 -->|"#gt;"| q16
  q17 -->|"/"| q18
  q18 -->|"cualquiera menos \n"| q18
  q19 -->|"\t, \n, \r, espacio"| q19
```

## Nota sobre q20

En el diagrama los 10 símbolos de un carácter llevan a un solo estado q20. En el código cada símbolo tiene su propio estado final (para saber qué token emitir sin volver a mirar el lexema). Ambos reconocen el mismo lenguaje; es solo una abreviatura del dibujo.
