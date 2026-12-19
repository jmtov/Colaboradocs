# @colaboradocs/deck-render

Datos → HTML. Toma un `Deck` y un `Theme` y devuelve un único `index.html` autocontenido: el CSS y el motor de navegación van dentro; las fuentes y los assets se piden por ruta relativa. Todo son funciones puras; no lee ni escribe archivos.

```ts
import { renderDeck } from '@colaboradocs/deck-render';

const { html } = renderDeck(deck, theme, { registry });   // valida antes de dibujar
```

## Qué trae

| Función | Para qué |
|---|---|
| `renderDeck(deck, theme, options)` | El HTML completo del deck. Lanza un error con la lista de problemas si el deck no es válido |
| `renderSlides(deck, options)` | El HTML de cada slide, sin validar: lo usa el editor para reemplazar una slide sin recargar |
| `renderBlock(s)` / `renderSlide` | Piezas sueltas |
| `createDeckEngine(root, options)` | El motor de navegación, sin framework ni globales: recibe la raíz `.deck-root` y devuelve `{ go, index, count, replaceSlide, refresh, setCells, highlight, setPreview, toggleTheme, destroy }`. Todo evento va sobre la raíz y `destroy()` lo quita todo |
| `deckRootHtml(slides, options)` | El contenedor (`.deck-root` con carril, progreso, controles y contador) que el motor espera; sirve para el documento y para montar el deck inline |
| `deckStyles(deck, theme, options)` | El CSS para montar el deck inline (`@font-face`, tema con `scope`, `BASE_CSS`, CSS del registro) y las fuentes que pide; `renderDeck` parte de él |
| `deckEngineConfig(deck, theme, options)` | Las opciones del motor para ese deck (modo base, botón de tema, zona de controles, cuentas regresivas) |
| `BASE_CSS` | La hoja base, toda colgada de `.deck-root` (el tema se pide con `styleToCss(style, mode, { scope: '.deck-root' })`) |
| `BASE_REGISTRY` | Componentes que todo tema trae (`hand-raise`) |
| `mergeRegistries` | Une registros de componentes; el último gana |

Área segura: la raíz no declara `--safe-*`; hereda los de la página (`var(--safe-top, 0px)`). El documento suelto los define con `env()` sobre la raíz.

Espacio tapado por el padre (contrato): si barras fijas flotan sobre el deck, el padre declara `--deck-inset-top`, `--deck-inset-right`, `--deck-inset-bottom` y `--deck-inset-left` (cualquier longitud CSS; ya incluyen el área segura que corresponda). El deck ocupa todo el espacio, el fondo llega a los bordes y cada slide suma esas variables a sus márgenes (tokens `pad-top`, `pad-bottom`, `pad-x`, `eyebrow-top`, `controls-top`, `hud-bottom`), no la raíz ni el carril. Sin ellas, cada lado vale `var(--safe-<lado>, 0px)`. `pad-x` usa el mayor de left y right.

Aire propio con barras encima (opcional): `--deck-offset-top` y `--deck-offset-bottom` reemplazan solo el aire propio de la slide (eyebrow y controles arriba, contador abajo) que se suma al inset; la franja entre eyebrow y contenido, y entre contenido y contador, no cambia. Sin ellas, valen los márgenes de siempre (el visor y el export no cambian). Padding superior efectivo con barra: inset + offset + franja; sin barra: inset + margen normal.

Opciones: `registry` (componentes y CSS propios de un tema o deck), `strings` (textos de la interfaz), `fontsPath`, `preview` (modo vista previa), `skipValidation`.

## Cómo dibuja

- **Cuadrícula.** Cada bloque va en una celda (`grid-column` / `grid-row`) que calcula `layoutContent` de deck-core. La animación de entrada y el orden del HTML siguen la posición, no el orden de la lista.
- **Estilo.** `BASE_CSS` solo usa variables; el tema las define. Una prueba exige que todo `font-size` salga de una variable y que no queden roles de texto huérfanos. Las filas fijadas y vacías dejan `--row-min`.
- **Raíz y carril.** Todo el CSS cuelga de `.deck-root`, un contenedor (`container-type: size`): las medidas son `cqw/cqh` y las consultas `@container`, no de la pantalla. Cada slide es una página de un carril con scroll horizontal y snap (`.deck-track`); lo que antes iba `fixed` (fondo, eyebrow, speaker, degradados) va `sticky` dentro de la slide. Las `@keyframes` y las variables tipadas (`@property`) llevan prefijo `deck-`.
- **Motor** (`createDeckEngine`): el índice sale del scroll del carril (`go` solo desplaza), teclas (flechas, espacio, Enter, Backspace, Home, End, T, F), clic en la slide, claro/oscuro (clave `deck-theme` por omisión), cuentas regresivas, texto deslizante, pantalla completa de la raíz, controles que salen con el puntero arriba. No toca la URL: avisa con `onSlide` y quien lo monta decide.
- **Documento autónomo.** `renderDeck` mete la raíz en un `<body>` mínimo y suma lo único global, en un solo lugar (`documentCss`, calculado del tema/variante/deck, nada fijo): `html`/`body` a pantalla completa, `color-scheme`, el `--safe-*` del teléfono y el fondo del `body` (el `bg` del modo base y, con `:has`, el del modo contrario) para que no haya parpadeo ni bordes; más `PRINT_CSS` (`@page` 13.333×7.5in y una slide por página, solo aquí porque `@page` no se acota a una raíz). Fuera de eso, solo quedan globales por naturaleza: `@font-face` y `@property --deck-*` (prefijadas); una prueba vigila que no se cuele otra regla sin raíz. Las fuentes van como archivos relativos (`fontsPath`, `RenderedDeck.fonts` dice cuáles copiar). Hoy no hay botón ni ruta que exporte: solo lo usan las pruebas. El script es el mismo motor, empaquetado por `scripts/build-engine.mjs` a `src/engine/standalone.generated.ts` (`npm run build:engine -w @colaboradocs/deck-render`; una prueba falla si está desactualizado), más `standalone.entry.ts`, el adaptador del documento suelto (lleva la slide en el hash y da el foco al teclado). No hay protocolo de mensajes: la web monta el motor inline.
- **Componentes registrados.** Un bloque `custom` pide un componente por nombre al registro; si no existe, es un error.

## Modo vista previa (`preview: true`)

Solo para el editor y la galería; el deck final no lleva nada de esto:

- El editor maneja el motor inline (`replaceSlide`, `setCells`, `highlight`, `setPreview`) y recibe `onSlide`, `onBlock`, `onHover`, `onAdd` y `onDelete`.
- Cada celda libre muestra un «+» para agregar un bloque, y cada bloque, un botón de eliminar al pasar el cursor.
- «Ver celdas» dibuja columnas, filas y celdas con su número.
- No hay zonas de clic para pasar de slide.

## Comandos

```sh
npm test -w @colaboradocs/deck-render
npm run typecheck -w @colaboradocs/deck-render
```

Lista de variables de estilo (tokens y colores) y su precedencia: [`ESQUEMA.md`](../deck-core/ESQUEMA.md#variables-de-estilo) de deck-core.
