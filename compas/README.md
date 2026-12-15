# Compás: analizador léxico y sintáctico

**Compás** es un lenguaje de dominio específico para describir piezas musicales sencillas con texto.
Este proyecto contiene las dos primeras fases de su compilador, en JavaScript (Node.js), sin dependencias:

1. **Analizador léxico**: autómata finito escrito a mano, sin expresiones regulares.
2. **Analizador sintáctico**: gramática LL(1) como datos, parser de descenso recursivo y recuperación de errores.

Las fases siguientes (semántica, eventos musicales o MIDI) quedan pendientes.

```
// Pieza de prueba
tempo = 120bpm;
compas = 4/4;
patron melodia {
    C4 1/4, E4 1/4, G4 1/2;
    silencio 1/2;
    C#5 1/2 forte;
}
pista piano "Intro" {
    repetir 4 { tocar melodia; }
    tocar melodia + 2;
    tempo = 120bpm -> 97.5bpm;
}
```

## Cómo usarlo

Requiere Node 18 o superior.

| Comando | Qué hace |
|---|---|
| `npm test` | Corre las 148 pruebas automáticas (`node --test`). |
| `npm run web` | Abre la interfaz en <http://localhost:3000/web/> (hace falta el servidor: los módulos ES no cargan con doble clic). |
| `node demo.mjs [archivo]` | Imprime los tokens de un archivo (por defecto `ejemplos/pieza.compas`). |
| `npm run arbol -- [archivo]` | Imprime los errores y el árbol sintáctico. |
| `npm run simbolos -- [archivo]` | Imprime la tabla de símbolos (cada lexema reconocido, en orden). |
| `npm run tabla` | Regenera `docs/tabla_transicion.md` (tabla y diagrama del AFD) desde `src/automata.js`. |
| `npm run gramatica` | Regenera `docs/gramatica.md` (producciones, FIRST/FOLLOW, tabla M, AFD por regla). Falla si la gramática deja de ser LL(1). |

Como librería:

```js
import { analizar, filasSimbolos } from './src/index.js';
const r = analizar(texto);
r.tokens;               // tokens (incluye TK_FNA al final)
r.erroresLexicos;       // mensajes "Error léxico (línea L, columna C): ..."
r.arbol;                // árbol sintáctico (siempre un Programa; puede contener nodos Error)
r.erroresSintacticos;   // mensajes "Error sintáctico (línea L, columna C): ..."
r.completo;             // true si no hubo errores sintácticos
filasSimbolos(r.tokens); // la tabla de símbolos (ver «Tabla de símbolos»)
r.tablaSimbolos;        // registro interno de nombres: { simbolos, usos, sinDefinir }
```

## Estructura

```
src/
  tokens.js     tipos de token, palabras reservadas y tabla de tokens (patrón, ejemplo, acción, descripción)
  clases.js     clases de carácter ([0-9], [a-z]...)
  automata.js   estados, estados de aceptación y función de transición δ
  lexer.js      algoritmo: maximal munch, retroceso, línea/columna, errores
  traza.js      recorrido del AFD por lexema (estados, retroceso) y numeración q0..q20 del diagrama
  gramatica.js  la gramática de Compás como datos (única fuente de verdad)
  ll1.js        anulables, FIRST, FOLLOW, tabla M[A,a] y verificación LL(1)
  parser.js     descenso recursivo, árbol con atributos, recuperación de errores
  simbolos.js   tabla de símbolos (filasSimbolos) y registro interno de nombres declarados
  sugerencias.js  reservadas mal escritas: distancia de Damerau-Levenshtein y palabra cortada
  autocompletar.js  qué sugerir en el editor según la palabra y el contexto
  derivacion.js  árbol de derivación (reconstruido de la derivación por la izquierda que hace el parser)
  dibujo.js     distribución del árbol para dibujarlo (cuadros y líneas con coordenadas)
  arbol.js      árbol a texto (consola)
  index.js      tokenizar(), analizarSintactico() y analizar() (léxico + sintáctico + símbolos)
test/           tablas.test.js, lexer.test.js, gramatica.test.js, parser.test.js, simbolos.test.js, dibujo.test.js, traza.test.js
web/            interfaz (index.html, app.js, automata.js, estilos.css, logo.png, favicon.png)
docs/           documentación generada desde el código
ejemplos/       pieza.compas
```

## Analizador léxico

- **Un solo AFD combinado** (q0 a q20) que es la unión de los AFD de cada token. Los primeros caracteres de cada token no se solapan, así que el autómata es determinista.
- **Coincidencia más larga**: se avanza mientras haya transición y se recuerda el último estado de aceptación. Al quedarse sin transición se *retrocede* a ese punto (`120bmp` da `120` y luego `bmp`).
- **Desempate**: una palabra reservada se reconoce con el patrón de `ID` y luego se busca en la tabla (`tempo` es reservada, `tempo2` es `ID`).
- **Errores**: un carácter que no forma token se reporta como `AUX_ERROR` y se sigue leyendo. Un emoji es un solo error.
- Líneas y columnas empiezan en 1; `\r\n` cuenta como un solo salto; `fin` es exclusivo. Línea y columna se calculan después de decidir cada lexema, nunca durante la exploración, para que el retroceso no obligue a deshacer contadores.
- `LIT_FRACCION` sirve para duraciones y para el compás; el sintáctico decide cuál es por el contexto.

## Analizador sintáctico

- **La gramática es LL(1)** y está en `src/gramatica.js` como datos. De ahí se calculan FIRST, FOLLOW y la tabla M, y se verifica que ninguna celda tenga dos producciones. Las pruebas comprueban que ese verificador sí detecta gramáticas que no son LL(1).
- **Parser híbrido**: una función por no terminal (descenso recursivo), pero cada decisión se toma consultando la tabla M. Así la gramática y el parser no se pueden contradecir.
- **Árbol con atributos** (`{tipo, atributos, hijos, linea, columna, inicio, fin}`): por ejemplo `Nota` trae letra, alteración, octava, duración y dinámica; `Tocar` trae la transposición con signo. El semántico no tendrá que releer tokens.
- **Recuperación en modo pánico**: si una sentencia falla, se registra el error, se descartan tokens hasta un `;` (o el `}` que cierra el bloque) y se sigue, de modo que se reportan varios errores en una sola pasada. Lo descartado queda como nodo `Error`. Una declaración nueva (`patron`, `pista`, `compas`) dentro de un bloque indica que faltó un `}`.
- **Reservadas mal escritas** (`compsa`, `comp`, `tocr`, `repetri`, `frote`…). El léxico no puede decidir que `compsa` es un error, porque también es un identificador válido (podría ser el nombre de un patrón). Por eso trabajan las dos fases:
  1. El **léxico** devuelve `ID` y solo anota en el token si se parece a una reservada (`src/sugerencias.js`): distancia de Damerau-Levenshtein de 1 para reservadas de hasta 5 letras y de 2 para las más largas (cambiar, quitar, agregar o intercambiar dos letras vecinas), o la palabra cortada desde 3 letras (`comp`, `compa`).
  2. El **sintáctico** decide con el contexto: si ese `ID` aparece donde no cabe un `ID` pero sí la reservada parecida, reporta **dos errores**, uno léxico (*'compsa' no es una palabra reservada; ¿quisiste decir 'compas'?*) y uno sintáctico (*se esperaba ... pero se encontró 'compsa'. ¿Quisiste decir 'compas'?*), y **sigue analizando como si dijera la reservada correcta**, así que el resto de la línea no produce errores en cascada. La fila que el léxico había creado para ese "identificador" se quita de la tabla de símbolos.
  3. Donde sí va un nombre, no hay error: `pista pista1 { }` y `patron temp { }` son válidos. Una palabra que no se parece lo suficiente (`fuerte = 4/4;`) da el error sintáctico normal y se recupera en modo pánico.
- **Sin errores en cascada**: el parser no ve los `AUX_ERROR` del lexer, y un error en la misma posición que el anterior no se vuelve a reportar.

## Árbol dibujado

La pestaña *Sintaxis* dibuja el árbol como diagrama SVG (vista *Dibujo*) o como lista plegable (vista *Lista*). `src/dibujo.js` calcula las posiciones sin tocar el DOM (por eso se puede probar): el ancho de un subárbol es el mayor entre su cuadro y la suma de sus hijos, los hijos se reparten de izquierda a derecha y el padre se centra entre el primer y el último hijo. Cada nodo es un cuadro con su tipo y un resumen (`C4 1/4`, `suave < forte`, `×4`…), coloreado por familia; los nodos `Error` salen en rojo. Clic en un nodo selecciona su texto en el código; el círculo bajo un nodo oculta o muestra su subárbol; hay zoom (−, Ajustar, +). Se redibuja en cada cambio del editor.

Límite: con más de 1500 cuadros visibles se muestra la lista (dibujarlos haría lenta la página); con *Contraer todo* o los círculos se reduce lo visible.

## Árbol sintáctico y árbol de derivación

La pestaña *Sintaxis* muestra dos árboles (botones *Sintáctico* / *Derivación*), cada uno como dibujo o como lista:

- **Árbol sintáctico (abstracto)**: lo que construye el parser para las siguientes fases. Solo tiene lo que importa (`Patron`, `Nota`, `Tocar`…) con sus atributos; no aparecen los no terminales auxiliares (`Declaraciones`, `MasEventos`…) ni la puntuación.
- **Árbol de derivación (concreto)**: la gramática tal cual. Cada nodo interior es un **no terminal** con el número de la producción que se le aplicó (`P4`, igual que en la pestaña *Gramática*), sus hijos son exactamente los símbolos del lado derecho de esa producción, las hojas son los **tokens** y las producciones vacías aparecen como **ε**.

Cómo se obtiene (`src/derivacion.js`): el parser es predictivo descendente, así que las producciones que elige con la tabla M, en orden, forman una **derivación por la izquierda**. El parser registra esa secuencia (cada producción elegida y cada token consumido) y el árbol se reconstruye con una pila, como un analizador LL(1) con pila: se saca el siguiente símbolo pendiente; si es no terminal se expande con la producción registrada, y si es terminal se empareja con el token consumido. Las pruebas verifican las dos propiedades que definen un árbol de derivación: cada nodo interior corresponde a una producción real y las hojas, de izquierda a derecha, son exactamente los tokens del programa.

- Con un **error sintáctico**, el programa no pertenece al lenguaje y no existe un árbol de derivación completo: se muestra hasta el primer error y los símbolos que faltaban quedan como *sin derivar* (borde punteado rojo). Una reservada mal escrita que el parser corrigió (`compsa` → `compas`) no corta el árbol.
- Los `AUX_ERROR` no forman parte de la derivación (el parser no los recibe).
- Cada declaración, instrucción o evento agrega un nivel (`Declaraciones → Declaracion Declaraciones`). Con más de 1000 niveles el árbol de derivación no se construye (se avisa) para no volver lenta la página; el resto del análisis no cambia.

## Tabla de tokens

Es la tabla del documento: un renglón por **tipo de token** del lenguaje, con su **patrón (ER)**, un **ejemplo**, la **acción** que hace el analizador léxico al reconocerlo y su **descripción**. No depende del programa que se analice. Está en `src/tokens.js` (`CATALOGO`, `ACCION`, `CATEGORIA`) y se muestra en la pestaña *Tokens*.

## Tabla de símbolos

La crea el **análisis léxico**: entra **cada lexema que reconoce** (todo lo que cumple con un patrón), en el orden en que aparece, con su token, valor y posición. Los espacios, los comentarios, los errores léxicos (van a su propia lista) y el fin de entrada `TK_FNA` (no tiene lexema) no entran. La usa el **análisis sintáctico**: `analizarSintactico(tokens)` la recorre en ese mismo orden para validar la gramática, así que sin ella no hay sintáctico.

Columnas: **#, Token, Lexema, Valor, Renglón y Columna**. Son los datos que usa el sintáctico: el token para elegir la regla de la gramática, el lexema para los nombres y los mensajes, el valor para los atributos del árbol (bpm, compás, título) y el renglón y la columna para los errores (# solo numera las filas). Está en `src/simbolos.js` (`filasSimbolos(tokens)`) y se muestra en la pestaña *Símbolos*. Con `ejemplos/pieza.compas` (`npm run simbolos`):

```
#   TOKEN             LEXEMA    VALOR  RENGLÓN  COLUMNA
1   PR_TEMPO          tempo     —      2        1
2   OP_ASIGNA         =         —      2        7
3   LIT_TEMPO         120bpm    120    2        9
4   DEL_PUNTO_COMA    ;         —      2        15
5   PR_COMPAS         compas    —      3        1
6   OP_ASIGNA         =         —      3        8
7   LIT_FRACCION      4/4       4/4    3        10
8   DEL_PUNTO_COMA    ;         —      3        13
9   PR_PATRON         patron    —      5        1
10  ID                melodia   —      5        8
11  DEL_LLAVE_ABRE    {         —      5        16
12  LIT_NOTA          C4        —      6        5
13  LIT_FRACCION      1/4       1/4    6        8
...
75  DEL_PUNTO_COMA    ;         —      22       30
76  DEL_LLAVE_CIERRA  }         —      23       1
```

**Registro interno de nombres.** Además, `src/simbolos.js` lleva por dentro un registro de los nombres declarados (`TablaSimbolos`, en `r.tablaSimbolos`): el sintáctico anota ahí cada `patron` y `pista` que se declara y cada `tocar`. No se muestra; sirve para que la etapa semántica sepa qué nombres existen (un `tocar` de un patrón que nunca se declara queda en `sinDefinir`, y un nombre declarado dos veces, en `redeclaraciones`).

Funciones del analizador según la actividad: tokens → árbol (hecho), tabla de símbolos (hecho), reporte de errores (hecho), chequeo de tipos (por casilla, lo impone la gramática; lo demás es semántico) y código intermedio (etapa posterior).

## Interfaz web

`npm run web` y abrir <http://localhost:3000/web/>. Usa los mismos módulos de `src/` que la consola, así que lo que se ve ahí es exactamente lo que hace el compilador.

- **Editor** con resaltado por tipo de token, números de línea y subrayado de los errores léxicos y sintácticos. `Tab` / `Shift+Tab` sangran o quitan sangría (también varias líneas seleccionadas); `Esc` y luego `Tab` sale del editor.
- **Autocompletado** (como VS Code): al escribir aparece una lista bajo el cursor; `Tab` o `Enter` acepta, `↑`/`↓` elige, `Esc` cierra y `Ctrl+Espacio` la abre a mano. Sugiere según el contexto: después de `tocar`, los patrones declarados (del árbol sintáctico); después de `patron` o `pista`, nada (ahí se inventa un nombre); en los demás lugares, las palabras reservadas. Si la palabra es una reservada mal escrita (`compsa`), la primera opción es la corrección (✎ `compas`), y basta con poner el cursor sobre una palabra subrayada así para que la ofrezca. No sugiere dentro de comentarios ni cadenas. La lógica está en `src/autocompletar.js` (sin DOM, con pruebas); aceptar una sugerencia se puede deshacer con `Ctrl+Z`.
- **Barra de estado**: indica si el programa es válido o cuántos errores tiene, muestra el primero (clic para ir a él) y la línea y columna del cursor.
- **Archivos**: *Abrir* (`Ctrl+O`) o arrastrar un `.compas` sobre el editor; *Guardar* (`Ctrl+S`) lo descarga. El código se guarda solo en el navegador y se recupera al volver a abrir la página.
- **Pestañas** (navegables con las flechas del teclado): *Símbolos* (tabla de símbolos), *Tokens* (tabla de tokens del lenguaje), *Sintaxis* (entrada del parser, árbol sintáctico y árbol de derivación), *Gramática* (producciones, FIRST/FOLLOW y tabla M calculadas en vivo), *Errores* y *Autómata* (tabla de transición). Clic en cualquier fila, nodo o error para seleccionarlo en el código.
- **Autómata**: dibuja el AFD léxico completo (q0 a q20) y muestra el recorrido de cada lexema del código: los estados que visita, el estado que lo acepta y, si leyó caracteres de más, el retroceso (línea punteada naranja) y el estado donde se atoró. Debajo aparece la traza paso a paso (estado, carácter, siguiente estado). Con *Todo el código* el grosor de cada transición indica cuántas veces se usó. *▶ Reproducir* anima la lectura carácter por carácter y pasa al siguiente lexema; *Seguir el cursor* traza el lexema donde está el cursor; *Ampliar* muestra el diagrama en pantalla completa. La traza sale de `src/traza.js`, que usa la misma función δ que el lexer (las pruebas verifican que coinciden token por token y que las aristas dibujadas son exactamente las de δ).
- **Tema claro/oscuro**: sigue al sistema; el botón ◐ lo cambia y se recuerda.

## Pruebas

`npm test` ejecuta 148 pruebas (cobertura de líneas ~99.7 %): todos los casos de la especificación léxica, el programa de ejemplo completo (con `\n` y con `\r\n`), FIRST/FOLLOW esperados, 500 oraciones generadas desde la gramática que el parser debe aceptar, un programa que ejercita las 35 producciones, errores con su mensaje exacto, recuperación, dos *fuzz* de 1000 entradas rotas al azar, la traza del autómata, la tabla de símbolos (cada lexema en orden, sin espacios, comentarios ni errores; es la secuencia que recibe el sintáctico), la tabla de tokens (cada tipo con patrón, ejemplo, acción y descripción), el registro interno de nombres (usos, repeticiones anidadas, redeclarados y sin definir), las reservadas mal escritas (sugerencia, los dos errores, recuperación y nombres parecidos que sí son válidos), el autocompletado (contexto, correcciones, comentarios y cadenas), el árbol de derivación (cada nodo es una producción real, sus hojas son exactamente los tokens, también en 500 programas generados al azar; corte en el primer error; programas enormes) y la distribución del árbol dibujado (sin solapes, padre centrado, colapsar).

## Límites conocidos y decisiones abiertas

- **Un archivo vacío es válido** (`Programa` es anulable). Exigir `tempo` o `compas` le toca al semántico.
- **Los paréntesis** existen como tokens pero la gramática no los usa: si aparecen, el sintáctico los reporta como símbolo inesperado.
- **`silencio` puede ir dentro de una lista con comas** (`C4 1/4, silencio 1/4;`). Es una ampliación de la gramática; se revierte con dos líneas en `gramatica.js`.
- **Máximo 200 `repetir` anidados.** El parser es recursivo y sin tope agotaría la pila; pasado el límite se reporta un error normal.
- **Pendiente del semántico:** patrones no definidos o repetidos, que los patrones sumen compases enteros, dinámicas incoherentes como `forte < suave`.

