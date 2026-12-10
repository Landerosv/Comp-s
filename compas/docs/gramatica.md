# Gramática de Compás

Generada automáticamente desde `src/gramatica.js` (`node gramatica.mjs`). `$` es el marcador de fin de entrada (el token `TK_FNA`).

## 1. Producciones (BNF)

Los terminales son los tipos de token del lexer. Las listas usan recursión a la derecha porque LL(1) no admite recursión izquierda.

```
P1  Programa → Declaraciones
P2  Declaraciones → Declaracion Declaraciones
P3  Declaraciones → ε
P4  Declaracion → PR_TEMPO OP_ASIGNA LIT_TEMPO DEL_PUNTO_COMA
P5  Declaracion → PR_COMPAS OP_ASIGNA LIT_FRACCION DEL_PUNTO_COMA
P6  Declaracion → PR_PATRON ID DEL_LLAVE_ABRE ListaPatron DEL_LLAVE_CIERRA
P7  Declaracion → PR_PISTA ID NombrePista DEL_LLAVE_ABRE ListaPista DEL_LLAVE_CIERRA
P8  NombrePista → LIT_CADENA
P9  NombrePista → ε
P10 ListaPatron → InstrPatron ListaPatron
P11 ListaPatron → ε
P12 InstrPatron → Evento MasEventos DEL_PUNTO_COMA
P13 InstrPatron → Dinamica Cambio Dinamica DEL_PUNTO_COMA
P14 MasEventos → DEL_COMA Evento MasEventos
P15 MasEventos → ε
P16 Evento → LIT_NOTA LIT_FRACCION DinamicaOpc
P17 Evento → PR_SILENCIO LIT_FRACCION
P18 DinamicaOpc → Dinamica
P19 DinamicaOpc → ε
P20 Dinamica → PR_FORTE
P21 Dinamica → PR_MEDIO
P22 Dinamica → PR_SUAVE
P23 Cambio → OP_MENOR
P24 Cambio → OP_MAYOR
P25 ListaPista → InstrPista ListaPista
P26 ListaPista → ε
P27 InstrPista → PR_TOCAR ID Transposicion DEL_PUNTO_COMA
P28 InstrPista → PR_REPETIR LIT_ENTERO DEL_LLAVE_ABRE ListaPista DEL_LLAVE_CIERRA
P29 InstrPista → PR_TEMPO OP_ASIGNA LIT_TEMPO CambioTempo DEL_PUNTO_COMA
P30 Transposicion → Signo LIT_ENTERO
P31 Transposicion → ε
P32 Signo → OP_MAS
P33 Signo → OP_MENOS
P34 CambioTempo → OP_FLECHA LIT_TEMPO
P35 CambioTempo → ε
```

| Token | Ejemplo |
|---|---|
| `PR_TEMPO` | `tempo` |
| `OP_ASIGNA` | `=` |
| `LIT_TEMPO` | `120bpm` |
| `DEL_PUNTO_COMA` | `;` |
| `PR_COMPAS` | `compas` |
| `LIT_FRACCION` | `1/4` |
| `PR_PATRON` | `patron` |
| `ID` | `melodia` |
| `DEL_LLAVE_ABRE` | `{` |
| `DEL_LLAVE_CIERRA` | `}` |
| `PR_PISTA` | `pista` |
| `LIT_CADENA` | `"Intro"` |
| `DEL_COMA` | `,` |
| `LIT_NOTA` | `C#5` |
| `PR_SILENCIO` | `silencio` |
| `PR_FORTE` | `forte` |
| `PR_MEDIO` | `medio` |
| `PR_SUAVE` | `suave` |
| `OP_MENOR` | `<` |
| `OP_MAYOR` | `>` |
| `PR_TOCAR` | `tocar` |
| `PR_REPETIR` | `repetir` |
| `LIT_ENTERO` | `4` |
| `OP_MAS` | `+` |
| `OP_MENOS` | `-` |
| `OP_FLECHA` | `->` |

Tokens del lexer que la gramática **no usa**: `DEL_PAREN_ABRE`, `DEL_PAREN_CIERRA`. Si aparecen en un programa, el sintáctico los reporta como símbolo inesperado.

## 2. Anulables, FIRST y FOLLOW

| No terminal | Anulable | FIRST | FOLLOW |
|---|---|---|---|
| Programa | sí | `{ε, PR_TEMPO, PR_COMPAS, PR_PATRON, PR_PISTA}` | `{$}` |
| Declaraciones | sí | `{ε, PR_TEMPO, PR_COMPAS, PR_PATRON, PR_PISTA}` | `{$}` |
| Declaracion | no | `{PR_TEMPO, PR_COMPAS, PR_PATRON, PR_PISTA}` | `{PR_TEMPO, PR_COMPAS, PR_PATRON, PR_PISTA, $}` |
| NombrePista | sí | `{ε, LIT_CADENA}` | `{DEL_LLAVE_ABRE}` |
| ListaPatron | sí | `{ε, LIT_NOTA, PR_SILENCIO, PR_FORTE, PR_MEDIO, PR_SUAVE}` | `{DEL_LLAVE_CIERRA}` |
| InstrPatron | no | `{LIT_NOTA, PR_SILENCIO, PR_FORTE, PR_MEDIO, PR_SUAVE}` | `{DEL_LLAVE_CIERRA, LIT_NOTA, PR_SILENCIO, PR_FORTE, PR_MEDIO, PR_SUAVE}` |
| MasEventos | sí | `{ε, DEL_COMA}` | `{DEL_PUNTO_COMA}` |
| Evento | no | `{LIT_NOTA, PR_SILENCIO}` | `{DEL_PUNTO_COMA, DEL_COMA}` |
| DinamicaOpc | sí | `{ε, PR_FORTE, PR_MEDIO, PR_SUAVE}` | `{DEL_PUNTO_COMA, DEL_COMA}` |
| Dinamica | no | `{PR_FORTE, PR_MEDIO, PR_SUAVE}` | `{DEL_PUNTO_COMA, DEL_COMA, OP_MENOR, OP_MAYOR}` |
| Cambio | no | `{OP_MENOR, OP_MAYOR}` | `{PR_FORTE, PR_MEDIO, PR_SUAVE}` |
| ListaPista | sí | `{ε, PR_TEMPO, PR_TOCAR, PR_REPETIR}` | `{DEL_LLAVE_CIERRA}` |
| InstrPista | no | `{PR_TEMPO, PR_TOCAR, PR_REPETIR}` | `{PR_TEMPO, DEL_LLAVE_CIERRA, PR_TOCAR, PR_REPETIR}` |
| Transposicion | sí | `{ε, OP_MAS, OP_MENOS}` | `{DEL_PUNTO_COMA}` |
| Signo | no | `{OP_MAS, OP_MENOS}` | `{LIT_ENTERO}` |
| CambioTempo | sí | `{ε, OP_FLECHA}` | `{DEL_PUNTO_COMA}` |

## 3. Tabla predictiva M[A, a]

Cada celda es el número de la producción (P#) que se aplica; `—` es error sintáctico.

| | `PR_TEMPO` | `OP_ASIGNA` | `LIT_TEMPO` | `DEL_PUNTO_COMA` | `PR_COMPAS` | `LIT_FRACCION` | `PR_PATRON` | `ID` | `DEL_LLAVE_ABRE` | `DEL_LLAVE_CIERRA` | `PR_PISTA` | `LIT_CADENA` | `DEL_COMA` | `LIT_NOTA` | `PR_SILENCIO` | `PR_FORTE` | `PR_MEDIO` | `PR_SUAVE` | `OP_MENOR` | `OP_MAYOR` | `PR_TOCAR` | `PR_REPETIR` | `LIT_ENTERO` | `OP_MAS` | `OP_MENOS` | `OP_FLECHA` | `$` |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| **Programa** | P1 | — | — | — | P1 | — | P1 | — | — | — | P1 | — | — | — | — | — | — | — | — | — | — | — | — | — | — | — | P1 |
| **Declaraciones** | P2 | — | — | — | P2 | — | P2 | — | — | — | P2 | — | — | — | — | — | — | — | — | — | — | — | — | — | — | — | P3 |
| **Declaracion** | P4 | — | — | — | P5 | — | P6 | — | — | — | P7 | — | — | — | — | — | — | — | — | — | — | — | — | — | — | — | — |
| **NombrePista** | — | — | — | — | — | — | — | — | P9 | — | — | P8 | — | — | — | — | — | — | — | — | — | — | — | — | — | — | — |
| **ListaPatron** | — | — | — | — | — | — | — | — | — | P11 | — | — | — | P10 | P10 | P10 | P10 | P10 | — | — | — | — | — | — | — | — | — |
| **InstrPatron** | — | — | — | — | — | — | — | — | — | — | — | — | — | P12 | P12 | P13 | P13 | P13 | — | — | — | — | — | — | — | — | — |
| **MasEventos** | — | — | — | P15 | — | — | — | — | — | — | — | — | P14 | — | — | — | — | — | — | — | — | — | — | — | — | — | — |
| **Evento** | — | — | — | — | — | — | — | — | — | — | — | — | — | P16 | P17 | — | — | — | — | — | — | — | — | — | — | — | — |
| **DinamicaOpc** | — | — | — | P19 | — | — | — | — | — | — | — | — | P19 | — | — | P18 | P18 | P18 | — | — | — | — | — | — | — | — | — |
| **Dinamica** | — | — | — | — | — | — | — | — | — | — | — | — | — | — | — | P20 | P21 | P22 | — | — | — | — | — | — | — | — | — |
| **Cambio** | — | — | — | — | — | — | — | — | — | — | — | — | — | — | — | — | — | — | P23 | P24 | — | — | — | — | — | — | — |
| **ListaPista** | P25 | — | — | — | — | — | — | — | — | P26 | — | — | — | — | — | — | — | — | — | — | P25 | P25 | — | — | — | — | — |
| **InstrPista** | P29 | — | — | — | — | — | — | — | — | — | — | — | — | — | — | — | — | — | — | — | P27 | P28 | — | — | — | — | — |
| **Transposicion** | — | — | — | P31 | — | — | — | — | — | — | — | — | — | — | — | — | — | — | — | — | — | — | — | P30 | P30 | — | — |
| **Signo** | — | — | — | — | — | — | — | — | — | — | — | — | — | — | — | — | — | — | — | — | — | — | — | P32 | P33 | — | — |
| **CambioTempo** | — | — | — | P35 | — | — | — | — | — | — | — | — | — | — | — | — | — | — | — | — | — | — | — | — | — | P34 | — |

**Verificación LL(1): sin conflictos** (ninguna celda tiene más de una producción).

## 4. AFD sintáctico de cada regla

Un autómata por no terminal: cada alternativa es un camino, las alternativas que comparten prefijo comparten estados. Una arista con `«Nombre»` significa "ejecutar el AFD de esa regla" (llamada); una arista con un token consume ese token. Doble círculo = se puede terminar la regla ahí. Si el estado inicial es doble, la regla acepta ε.

### Programa

```mermaid
flowchart LR
  inicio(( )) --> q0
  q0((q0))
  q1(((q1)))
  q0 -->|"«Declaraciones»"| q1
```

### Declaraciones

```mermaid
flowchart LR
  inicio(( )) --> q0
  q0(((q0)))
  q1((q1))
  q2(((q2)))
  q0 -->|"«Declaracion»"| q1
  q1 -->|"«Declaraciones»"| q2
```

### Declaracion

```mermaid
flowchart LR
  inicio(( )) --> q0
  q0((q0))
  q1((q1))
  q2((q2))
  q3((q3))
  q4(((q4)))
  q5((q5))
  q6((q6))
  q7((q7))
  q8(((q8)))
  q9((q9))
  q10((q10))
  q11((q11))
  q12((q12))
  q13(((q13)))
  q14((q14))
  q15((q15))
  q16((q16))
  q17((q17))
  q18((q18))
  q19(((q19)))
  q0 -->|"PR_TEMPO"| q1
  q1 -->|"OP_ASIGNA"| q2
  q2 -->|"LIT_TEMPO"| q3
  q3 -->|"DEL_PUNTO_COMA"| q4
  q0 -->|"PR_COMPAS"| q5
  q5 -->|"OP_ASIGNA"| q6
  q6 -->|"LIT_FRACCION"| q7
  q7 -->|"DEL_PUNTO_COMA"| q8
  q0 -->|"PR_PATRON"| q9
  q9 -->|"ID"| q10
  q10 -->|"DEL_LLAVE_ABRE"| q11
  q11 -->|"«ListaPatron»"| q12
  q12 -->|"DEL_LLAVE_CIERRA"| q13
  q0 -->|"PR_PISTA"| q14
  q14 -->|"ID"| q15
  q15 -->|"«NombrePista»"| q16
  q16 -->|"DEL_LLAVE_ABRE"| q17
  q17 -->|"«ListaPista»"| q18
  q18 -->|"DEL_LLAVE_CIERRA"| q19
```

### NombrePista

```mermaid
flowchart LR
  inicio(( )) --> q0
  q0(((q0)))
  q1(((q1)))
  q0 -->|"LIT_CADENA"| q1
```

### ListaPatron

```mermaid
flowchart LR
  inicio(( )) --> q0
  q0(((q0)))
  q1((q1))
  q2(((q2)))
  q0 -->|"«InstrPatron»"| q1
  q1 -->|"«ListaPatron»"| q2
```

### InstrPatron

```mermaid
flowchart LR
  inicio(( )) --> q0
  q0((q0))
  q1((q1))
  q2((q2))
  q3(((q3)))
  q4((q4))
  q5((q5))
  q6((q6))
  q7(((q7)))
  q0 -->|"«Evento»"| q1
  q1 -->|"«MasEventos»"| q2
  q2 -->|"DEL_PUNTO_COMA"| q3
  q0 -->|"«Dinamica»"| q4
  q4 -->|"«Cambio»"| q5
  q5 -->|"«Dinamica»"| q6
  q6 -->|"DEL_PUNTO_COMA"| q7
```

### MasEventos

```mermaid
flowchart LR
  inicio(( )) --> q0
  q0(((q0)))
  q1((q1))
  q2((q2))
  q3(((q3)))
  q0 -->|"DEL_COMA"| q1
  q1 -->|"«Evento»"| q2
  q2 -->|"«MasEventos»"| q3
```

### Evento

```mermaid
flowchart LR
  inicio(( )) --> q0
  q0((q0))
  q1((q1))
  q2((q2))
  q3(((q3)))
  q4((q4))
  q5(((q5)))
  q0 -->|"LIT_NOTA"| q1
  q1 -->|"LIT_FRACCION"| q2
  q2 -->|"«DinamicaOpc»"| q3
  q0 -->|"PR_SILENCIO"| q4
  q4 -->|"LIT_FRACCION"| q5
```

### DinamicaOpc

```mermaid
flowchart LR
  inicio(( )) --> q0
  q0(((q0)))
  q1(((q1)))
  q0 -->|"«Dinamica»"| q1
```

### Dinamica

```mermaid
flowchart LR
  inicio(( )) --> q0
  q0((q0))
  q1(((q1)))
  q2(((q2)))
  q3(((q3)))
  q0 -->|"PR_FORTE"| q1
  q0 -->|"PR_MEDIO"| q2
  q0 -->|"PR_SUAVE"| q3
```

### Cambio

```mermaid
flowchart LR
  inicio(( )) --> q0
  q0((q0))
  q1(((q1)))
  q2(((q2)))
  q0 -->|"OP_MENOR"| q1
  q0 -->|"OP_MAYOR"| q2
```

### ListaPista

```mermaid
flowchart LR
  inicio(( )) --> q0
  q0(((q0)))
  q1((q1))
  q2(((q2)))
  q0 -->|"«InstrPista»"| q1
  q1 -->|"«ListaPista»"| q2
```

### InstrPista

```mermaid
flowchart LR
  inicio(( )) --> q0
  q0((q0))
  q1((q1))
  q2((q2))
  q3((q3))
  q4(((q4)))
  q5((q5))
  q6((q6))
  q7((q7))
  q8((q8))
  q9(((q9)))
  q10((q10))
  q11((q11))
  q12((q12))
  q13((q13))
  q14(((q14)))
  q0 -->|"PR_TOCAR"| q1
  q1 -->|"ID"| q2
  q2 -->|"«Transposicion»"| q3
  q3 -->|"DEL_PUNTO_COMA"| q4
  q0 -->|"PR_REPETIR"| q5
  q5 -->|"LIT_ENTERO"| q6
  q6 -->|"DEL_LLAVE_ABRE"| q7
  q7 -->|"«ListaPista»"| q8
  q8 -->|"DEL_LLAVE_CIERRA"| q9
  q0 -->|"PR_TEMPO"| q10
  q10 -->|"OP_ASIGNA"| q11
  q11 -->|"LIT_TEMPO"| q12
  q12 -->|"«CambioTempo»"| q13
  q13 -->|"DEL_PUNTO_COMA"| q14
```

### Transposicion

```mermaid
flowchart LR
  inicio(( )) --> q0
  q0(((q0)))
  q1((q1))
  q2(((q2)))
  q0 -->|"«Signo»"| q1
  q1 -->|"LIT_ENTERO"| q2
```

### Signo

```mermaid
flowchart LR
  inicio(( )) --> q0
  q0((q0))
  q1(((q1)))
  q2(((q2)))
  q0 -->|"OP_MAS"| q1
  q0 -->|"OP_MENOS"| q2
```

### CambioTempo

```mermaid
flowchart LR
  inicio(( )) --> q0
  q0(((q0)))
  q1((q1))
  q2(((q2)))
  q0 -->|"OP_FLECHA"| q1
  q1 -->|"LIT_TEMPO"| q2
```

## 5. Recuperación de errores (modo pánico)

Cuando una sentencia falla, el parser registra el error, **descarta tokens hasta un punto de sincronización** y sigue con la siguiente sentencia, para reportar varios errores en una sola pasada. En el árbol, lo descartado queda como un nodo `Error`.

| Dónde falló | Se descartan tokens hasta... |
|---|---|
| Dentro de un patrón, pista o `repetir` | el `;` que termina la sentencia (se consume), o el `}` que cierra el bloque (no se consume). Los bloques `{ ... }` anidados se saltan completos. |
| En el nivel superior | un `;`, un bloque `{ ... }` completo, o el inicio de la siguiente declaración (`tempo`, `compas`, `patron`, `pista`). |

Tokens que **solo** pueden iniciar una declaración de nivel superior: `PR_COMPAS`, `PR_PATRON`, `PR_PISTA`. Se calculan como FIRST(Declaracion) − FIRST(InstrPatron) − FIRST(InstrPista). Si aparecen dentro de un bloque, el parser concluye que faltó un `}` y cierra el bloque ahí.

Para no generar errores en cascada: (1) los `AUX_ERROR` del lexer no llegan al parser, (2) un error en la misma posición que el anterior se considera eco y no se vuelve a reportar.
