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
| `npm test` | Corre las 109 pruebas automáticas (`node --test`). |
| `npm run web` | Abre la interfaz en <http://localhost:3000/web/> (hace falta el servidor: los módulos ES no cargan con doble clic). |
| `node demo.mjs [archivo]` | Imprime los tokens de un archivo (por defecto `ejemplos/pieza.compas`). |
| `npm run arbol -- [archivo]` | Imprime los errores y el árbol sintáctico. |
| `npm run simbolos -- [archivo]` | Imprime la tabla de símbolos (y los `tocar` sin definir). |
| `npm run tabla` | Regenera `docs/tabla_transicion.md` (tabla y diagrama del AFD) desde `src/automata.js`. |
| `npm run gramatica` | Regenera `docs/gramatica.md` (producciones, FIRST/FOLLOW, tabla M, AFD por regla). Falla si la gramática deja de ser LL(1). |

Como librería:

```js
import { analizar } from './src/index.js';
const r = analizar(texto);
r.tokens;               // tokens (incluye TK_FNA al final)
r.erroresLexicos;       // mensajes "Error léxico (línea L, columna C): ..."
r.arbol;                // árbol sintáctico (siempre un Programa; puede contener nodos Error)
r.erroresSintacticos;   // mensajes "Error sintáctico (línea L, columna C): ..."
r.completo;             // true si no hubo errores sintácticos
r.tablaSimbolos;        // { simbolos, sinDefinir } (ver «Tabla de símbolos»)
```

## Estructura

```
src/
  tokens.js     tipos de token y tabla de palabras reservadas
  clases.js     clases de carácter ([0-9], [a-z]...) sin RegExp
  automata.js   estados, estados de aceptación y función de transición δ
  lexer.js      algoritmo: maximal munch, retroceso, línea/columna, errores
  traza.js      recorrido del AFD por lexema (estados, retroceso) y numeración q0..q20 del diagrama
  gramatica.js  la gramática de Compás como datos (única fuente de verdad)
  ll1.js        anulables, FIRST, FOLLOW, tabla M[A,a] y verificación LL(1)
  parser.js     descenso recursivo, árbol con atributos, recuperación de errores
  simbolos.js   tabla de símbolos (se construye a partir del árbol)
  dibujo.js     distribución del árbol para dibujarlo (cuadros y líneas con coordenadas)
  arbol.js      árbol a texto (consola)
  index.js      tokenizar(), analizarSintactico() y analizar() (léxico + sintáctico + símbolos)
test/           lexer.test.js, gramatica.test.js, parser.test.js, simbolos.test.js, dibujo.test.js, traza.test.js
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
- **Sin errores en cascada**: el parser no ve los `AUX_ERROR` del lexer, y un error en la misma posición que el anterior no se vuelve a reportar.

## Árbol dibujado

La pestaña *Sintaxis* dibuja el árbol como diagrama SVG (vista *Dibujo*) o como lista plegable (vista *Lista*). `src/dibujo.js` calcula las posiciones sin tocar el DOM (por eso se puede probar): el ancho de un subárbol es el mayor entre su cuadro y la suma de sus hijos, los hijos se reparten de izquierda a derecha y el padre se centra entre el primer y el último hijo. Cada nodo es un cuadro con su tipo y un resumen (`C4 1/4`, `suave < forte`, `×4`…), coloreado por familia; los nodos `Error` salen en rojo. Clic en un nodo selecciona su texto en el código; el círculo bajo un nodo oculta o muestra su subárbol; hay zoom (−, Ajustar, +). Se redibuja en cada cambio del editor.

Límite: con más de 1500 cuadros visibles se muestra la lista (dibujarlos haría lenta la página); con *Contraer todo* o los círculos se reduce lo visible.

## Tabla de símbolos

`src/simbolos.js` construye la tabla justo después del parser, recorriendo su árbol (`analizar()` la devuelve como `tablaSimbolos`): es el resultado del sintáctico y la entrada del semántico. Guarda cada nombre del programa con sus atributos. Con `ejemplos/pieza.compas` (`npm run simbolos`):

```
#  NOMBRE   TIPO         VALOR       ÁMBITO       RENGLÓN  COLUMNA
1  tempo    tempo (bpm)  120         global       2        1
2  compas   compás       4/4         global       3        1
3  melodia  patrón       duración 2  global       5        8
4  final    patrón       duración 1  global       11       8
5  piano    pista        "Intro"     global       16       7
6  tempo    tempo (bpm)  120 → 97.5  pista piano  22       5
```

- **Nombres**: patrones (valor = duración total, en redondas), pistas (valor = título), y `tempo` y `compas`, a los que el programa asigna un valor.
- **Ámbitos**: el global y uno por cada pista. Un `tempo = ...` dentro de una pista declara un tempo local de esa pista, que oculta al global solo ahí. Los `repetir` no abren ámbito porque no declaran nombres. Si un nombre se asigna varias veces en el mismo ámbito, hay una sola fila y vale la última asignación.
- **Operaciones**: `insertar` y `buscar(tabla, nombre, ámbito)`, que busca primero en el ámbito indicado y, si no encuentra el nombre, en el global.
- Además de las filas, la tabla guarda en `atributos` los datos en crudo para el semántico (la duración como fracción, el bpm como número) y en `usos` cada `tocar` con su ámbito, transposición y repeticiones.
- Decisión: la tabla solo **registra**; no lanza errores. Un nombre declarado dos veces en el mismo ámbito conserva su primera declaración y las demás van a `redeclaraciones`; un `tocar` de un nombre que no está en la tabla va a `sinDefinir`. Que eso sea error lo decide el análisis semántico.

Funciones del analizador según la actividad: tokens → árbol (hecho), tabla de símbolos (hecho), reporte de errores (hecho), chequeo de tipos (por casilla, lo impone la gramática; lo demás es semántico) y código intermedio (etapa posterior).

## Interfaz web

`npm run web` y abrir <http://localhost:3000/web/>. Usa los mismos módulos de `src/` que la consola, así que lo que se ve ahí es exactamente lo que hace el compilador.

- **Editor** con resaltado por tipo de token, números de línea y subrayado de los errores léxicos y sintácticos. `Tab` / `Shift+Tab` sangran o quitan sangría (también varias líneas seleccionadas); `Esc` y luego `Tab` sale del editor.
- **Barra de estado**: indica si el programa es válido o cuántos errores tiene, muestra el primero (clic para ir a él) y la línea y columna del cursor.
- **Archivos**: *Abrir* (`Ctrl+O`) o arrastrar un `.compas` sobre el editor; *Guardar* (`Ctrl+S`) lo descarga. El código se guarda solo en el navegador y se recupera al volver a abrir la página.
- **Pestañas** (navegables con las flechas del teclado): *Tokens*, *Sintaxis* (entrada del parser y árbol), *Símbolos*, *Gramática* (producciones, FIRST/FOLLOW y tabla M calculadas en vivo), *Errores* y *Autómata* (tabla de transición). Clic en cualquier fila, nodo o error para seleccionarlo en el código.
- **Autómata**: dibuja el AFD léxico completo (q0 a q20) y muestra el recorrido de cada lexema del código: los estados que visita, el estado que lo acepta y, si leyó caracteres de más, el retroceso (línea punteada naranja) y el estado donde se atoró. Debajo aparece la traza paso a paso (estado, carácter, siguiente estado). Con *Todo el código* el grosor de cada transición indica cuántas veces se usó. *▶ Reproducir* anima la lectura carácter por carácter y pasa al siguiente lexema; *Seguir el cursor* traza el lexema donde está el cursor; *Ampliar* muestra el diagrama en pantalla completa. La traza sale de `src/traza.js`, que usa la misma función δ que el lexer (las pruebas verifican que coinciden token por token y que las aristas dibujadas son exactamente las de δ).
- **Tema claro/oscuro**: sigue al sistema; el botón ◐ lo cambia y se recuerda.

## Pruebas

`npm test` ejecuta 109 pruebas (cobertura de líneas ~99.7 %): todos los casos de la especificación léxica, el programa de ejemplo completo (con `\n` y con `\r\n`), FIRST/FOLLOW esperados, 500 oraciones generadas desde la gramática que el parser debe aceptar, un programa que ejercita las 35 producciones, errores con su mensaje exacto, recuperación, dos *fuzz* de 1000 entradas rotas al azar, la traza del autómata, la tabla de símbolos (ámbitos y búsqueda local → global, usos, repeticiones anidadas, redeclarados y sin definir) y la distribución del árbol dibujado (sin solapes, padre centrado, colapsar).

## Límites conocidos y decisiones abiertas

- **Un archivo vacío es válido** (`Programa` es anulable). Exigir `tempo` o `compas` le toca al semántico.
- **Los paréntesis** existen como tokens pero la gramática no los usa: si aparecen, el sintáctico los reporta como símbolo inesperado.
- **`silencio` puede ir dentro de una lista con comas** (`C4 1/4, silencio 1/4;`). Es una ampliación de la gramática; se revierte con dos líneas en `gramatica.js`.
- **Máximo 200 `repetir` anidados.** El parser es recursivo y sin tope agotaría la pila; pasado el límite se reporta un error normal.
- **Pendiente del semántico:** patrones no definidos o repetidos, que los patrones sumen compases enteros, dinámicas incoherentes como `forte < suave`.
- **RegExp:** `src/` no usa ninguna. Solo `tabla.mjs` tiene una, para dar formato a las etiquetas del diagrama (pendiente confirmar con la maestra si está permitido).
