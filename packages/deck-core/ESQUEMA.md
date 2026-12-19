# Esquema v1: decks como datos

Un deck es un JSON (`Deck`) que se dibuja con un **tema**. Tipos en `packages/deck-core/src/schema/deck.types.ts`; temas en `packages/themes`. El renderizador está en `packages/deck-render` y el CLI en `packages/cli`; `decks/galeria` muestra todos los layouts y bloques con cada tema y variante (`npm run gallery`).

## Capas de estilo

```
tema (organización) → variante (evento) → deck → slide
```

- **Tema** (`Theme`): claro y oscuro **obligatorios**, `baseMode`, hasta 10 colores de categoría, tokens, fuentes, logo en claro y oscuro, variantes.
- **Variante:** una capa sobre el tema (tokens, colores, categorías, fuentes). Ejemplo: `solido` cambia la superficie de acento del tema neutro.
- **Deck** (`style`): la misma capa, para lo que sea propio de ese deck.
- **Slide** (`style.tokens`): solo tokens, en línea. El color y la forma de una slide se piden con `tone`, `category` y `density`, no con CSS.

Los nombres válidos son los de `TOKEN_DEFAULTS` (`theme.constants.ts`); la lista completa, con valores y uso, está en «Variables de estilo». Un nombre desconocido en un tema o variante es un aviso de validación; en el deck o la slide, se ignora.

### Colores
`bg`, `ink`, `accent` (marca: filete, números), `accentSurface` (relleno: fondo de slide, tarjeta o caja) y `onAccent` (texto sobre el relleno). `muted`, `faint`, `tint`, `line` y `lineStrong` se derivan con `color-mix` si el tema no los fija, así que cambiar `bg` o `ink` ajusta todo. La impresión siempre usa los colores claros.

### Categorías
Hasta 10 por tema (`--cat-1` … `--cat-10`), cada una con `light`, `dark` y `print` opcional. Se usan como acento (cuadro, icono, filete), **nunca como texto**, y el orden no cambia. Una slide o una tarjeta pide la suya con `category: <índice desde 0>`, que pone `--c`. En una slide, la categoría colorea el filete bajo el título, el borde superior de las personas y el cuadro de los iconos.

## Variables de estilo

La tabla de abajo es la lista completa de las variables CSS que un deck acepta; sale de `theme.constants.ts` (`TOKEN_DEFAULTS`, `COLOR_VARS`, `DERIVED_COLORS`) y una prueba (`variables.test.ts`) falla si la tabla y el código se separan. Para añadir o quitar una variable: se cambia `theme.constants.ts` y se actualiza la tabla.

### Quién puede sobrescribir qué

Orden de precedencia, de menor a mayor: **valor por defecto** (`TOKEN_DEFAULTS`) → **tema** (`tokens`, `colors`) → **variante** (`variants.<id>`) → **deck** (`style`) → **slide** (`style.tokens`, en línea).

| Capa | Tokens | Colores | Categorías | Fuentes |
|---|---|---|---|---|
| Tema | sí | sí (claro y oscuro obligatorios) | sí (hasta 10) | sí |
| Variante | sí | sí | sí (reemplaza la lista) | sí (reemplaza la lista) |
| Deck (`style`) | sí | sí | sí (reemplaza la lista) | sí (reemplaza la lista) |
| Slide (`style.tokens`) | sí | no: usa `tone`, `category`, `density` | no | no |

Un token que una capa no define queda como estaba. Ojo: un rol `text-*` toma el valor de la escala (`--big`, `--small`…) donde se declara, que es la raíz del deck; cambiar `--big` en una slide no mueve los roles, cambiar el rol sí.

### Saneo

Todo valor pasa por `safeCssValue` (`css.utils.ts`) al generar el CSS, se haya validado o no el deck. Un valor que no pasa **se omite** (no se lanza ni se avisa): texto vacío o de más de 400 caracteres, con `<`, `>`, `;`, `{`, `}`, `\`, saltos de línea o caracteres de control, comentarios (`/*`, `*/`), `@`, `url(`, `image-set(`, `image(`, `src(`, `expression(`, `javascript:`, o con comillas y paréntesis sin cerrar. Se aceptan números finitos. Los valores de color y de categoría van por el mismo saneo.

### Un nombre fuera de la lista

- `validateTheme` avisa `{ path: 'tokens.<nombre>', message: 'No es un token conocido.' }` por cada nombre desconocido en `tokens` del tema y en `variants.<id>.tokens` (con su ruta).
- `validateDeck` **no** revisa `deck.style.tokens` ni `style.tokens` de las slides: no hay aviso.
- Al renderizar (`styleToCss`, `slideStyleAttr`) los nombres que no están en `TOKEN_DEFAULTS` **se ignoran en silencio**, en cualquier capa. En `colors`, un nombre que no sea de `COLOR_VARS` también se ignora.

### Contrato `--deck-inset-*` / `--deck-offset-*`

No son tokens: los declara el **padre** del deck (no el tema). `--deck-inset-{top,right,bottom,left}` es lo que tapan barras fijas encima del slide (ya incluye el área segura; sin ellas vale `var(--safe-<lado>, 0px)`); `--deck-offset-{top,bottom}` es, opcional, el aire propio de arriba y abajo (eyebrow, controles, contador) cuando hay barras. Los tokens de la sección «Layout» los suman a sus márgenes. Detalle y ejemplos: [`packages/deck-render/README.md`](../deck-render/README.md).

### Tokens

Los grupos siguen los comentarios de `TOKEN_DEFAULTS`; «Cuadrícula» y «Movimiento» están juntos al final del archivo. Los valores son los de referencia; `calc`/`clamp` largos se resumen (en layout, `inset-*` y `offset-*` son los del contrato de arriba; «aire propio» es el `clamp` del eyebrow o del contador).

| Variable | Grupo | Por defecto | Para qué sirve |
|---|---|---|---|
| `--font-sans` | Tipografía | `"Geist", -apple-system, "Helvetica Neue", Arial, sans-serif` | Familia del texto corrido; las fuentes del tema la proveen. |
| `--font-mono` | Tipografía | `"Geist Mono", ui-monospace, "SF Mono", Menlo, monospace` | Familia monoespaciada: eyebrow, índices, notas, HUD. |
| `--font-title` | Tipografía | `var(--font-sans)` | Familia de los títulos; por omisión, `--font-sans`. |
| `--title-weight` | Tipografía | `600` | Grosor de los títulos. |
| `--title-tracking` | Tipografía | `-.04em` | Espaciado entre letras de los títulos. |
| `--title-leading` | Tipografía | `1` | Interlínea de los títulos. |
| `--title-transform` | Tipografía | `none` | `none` o `uppercase` en los títulos. |
| `--eyebrow-font` | Tipografía | `var(--font-mono)` | Familia del eyebrow (línea superior). |
| `--eyebrow-transform` | Tipografía | `uppercase` | Mayúsculas o no en el eyebrow. |
| `--eyebrow-tracking` | Tipografía | `.08em` | Espaciado entre letras del eyebrow. |
| `--eyebrow-mode-display` | Tipografía | `inline-flex` | `none` oculta la etiqueta del modo (Informar, Conversar, Decidir) en el eyebrow; `inline-flex` la muestra. |
| `--h1` | Escala | `clamp(2.8rem, min(7.6cqw, 14cqh), 8rem)` | Título de portada (`titleSize: xl`). Se acota por ancho y por alto del deck (`cqw`/`cqh`). |
| `--h1-lg` | Escala | `clamp(2.4rem, min(5.6cqw, 10cqh), 6rem)` | Título `lg`. |
| `--h1-md` | Escala | `clamp(2rem, min(4.4cqw, 8cqh), 4.6rem)` | Título `md`. |
| `--h2` | Escala | `clamp(2.2rem, min(5.2cqw, 9.5cqh), 5.4rem)` | Título `sm` y títulos de sección. |
| `--big` | Escala | `clamp(1.4rem, 2.3cqw, 2.4rem)` | Texto grande; base de varios `text-*`. |
| `--mid` | Escala | `clamp(1.1rem, 1.6cqw, 1.6rem)` | Texto medio; base de varios `text-*`. |
| `--small` | Escala | `clamp(.85rem, 1.1cqw, 1.1rem)` | Texto pequeño; base de la mayoría de los `text-*`. |
| `--xs` | Escala | `calc(var(--small) * .85)` | Texto mínimo (85 % de `--small`). |
| `--display` | Escala | `clamp(7rem, 22cqw, 22rem)` | Cifras grandes (`figure`). |
| `--date` | Escala | `clamp(3.6rem, 7cqw, 7rem)` | Día grande del bloque `date-box`. |
| `--text-lede` | Texto por rol | `var(--big)` | Subtítulo / texto de entrada. |
| `--text-mono` | Texto por rol | `var(--small)` | Texto en fuente monoespaciada. |
| `--text-note` | Texto por rol | `var(--small)` | Bloque `note`. |
| `--text-eyebrow` | Texto por rol | `var(--small)` | Eyebrow. |
| `--text-index` | Texto por rol | `var(--small)` | Números de lista y de sección. |
| `--text-list` | Texto por rol | `var(--big)` | Ítems de `list` `lg`. |
| `--text-list-detail` | Texto por rol | `var(--mid)` | Detalle de un ítem de `list` `lg`. |
| `--text-list-compact` | Texto por rol | `var(--mid)` | Ítems de `list` con `density: compact`. |
| `--text-list-detail-compact` | Texto por rol | `var(--small)` | Detalle de `list` en compacto. |
| `--text-list-md` | Texto por rol | `var(--mid)` | Ítems de `list` `md`. |
| `--text-list-md-detail` | Texto por rol | `calc(var(--mid) * .85)` | Detalle de `list` `md`. |
| `--text-card-kicker` | Texto por rol | `var(--small)` | Etiqueta superior de `card`. |
| `--text-card-title` | Texto por rol | `var(--big)` | Título de `card`. |
| `--text-card-title-compact` | Texto por rol | `var(--mid)` | Título de `card` en compacto. |
| `--text-card-text` | Texto por rol | `var(--small)` | Cuerpo de `card`. |
| `--text-card-footer` | Texto por rol | `var(--small)` | Pie de `card`. |
| `--text-source` | Texto por rol | `var(--small)` | Fuentes de `card`. |
| `--text-source-label` | Texto por rol | `var(--xs)` | Etiqueta de cada fuente. |
| `--text-person-role` | Texto por rol | `var(--small)` | Cargo en `person`. |
| `--text-person-name` | Texto por rol | `var(--big)` | Nombre en `person`. |
| `--text-figure` | Texto por rol | `var(--display)` | Cifra de `figure`. |
| `--text-figure-unit` | Texto por rol | `calc(var(--display) * .26)` | Unidad de `figure`. |
| `--text-figure-caption` | Texto por rol | `var(--mid)` | Leyenda de `figure`. |
| `--text-qr-link` | Texto por rol | `var(--mid)` | Enlace bajo el `qr`. |
| `--text-countdown` | Texto por rol | `var(--big)` | Cuenta atrás. |
| `--text-notice` | Texto por rol | `var(--small)` | Bloque `notice`. |
| `--text-agenda` | Texto por rol | `var(--mid)` | Ítems de `agenda`. |
| `--text-agenda-time` | Texto por rol | `var(--small)` | Hora en `agenda`. |
| `--text-agenda-detail` | Texto por rol | `var(--xs)` | Detalle en `agenda`. |
| `--text-event-date` | Texto por rol | `var(--big)` | Fecha de un evento en `timeline`. |
| `--text-event-text` | Texto por rol | `var(--small)` | Texto de un evento en `timeline`. |
| `--text-event-title` | Texto por rol | `calc(var(--small) * 1.15)` | Título de un evento en `timeline`. |
| `--text-datebox-day` | Texto por rol | `var(--date)` | Día de `date-box`. |
| `--text-datebox-month` | Texto por rol | `var(--mid)` | Mes de `date-box`. |
| `--text-chip` | Texto por rol | `var(--small)` | Bloque `chips`. |
| `--text-speaker` | Texto por rol | `var(--small)` | Nombre del ponente de la slide. |
| `--text-hud` | Texto por rol | `var(--small)` | Contador y reloj inferiores. |
| `--text-controls` | Texto por rol | `var(--small)` | Controles de arriba a la derecha. |
| `--text-hand` | Texto por rol | `var(--xs)` | Aviso de «mano alzada». |
| `--radius-card` | Forma y línea | `0` | Esquinas de `card` y cajas. |
| `--radius-pill` | Forma y línea | `0` | Esquinas de `chips` y etiquetas. |
| `--radius-frame` | Forma y línea | `0` | Esquinas de `image` y `qr`. |
| `--radius-badge` | Forma y línea | `0` | Esquinas del cuadro del icono. |
| `--line-w` | Forma y línea | `1px` | Grosor de las líneas. |
| `--line-style` | Forma y línea | `solid` | Estilo de las líneas (`solid`, `dashed`…). |
| `--rule-w` | Forma y línea | `6rem` | Largo del filete bajo el título. |
| `--rule-h` | Forma y línea | `3px` | Grosor del filete bajo el título. |
| `--pad-x` | Layout | `max(clamp(1.5rem, 8cqw, 9rem), inset-left, inset-right)` | Margen lateral de la slide; el mayor de `--deck-inset-left/right` si es más ancho. |
| `--pad-top` | Layout | `offset-top + (clamp(4.5rem, 12cqh, 7rem) − aire propio) + 1.5rem + inset-top` | Margen superior de la slide; suma `--deck-offset-top` y `--deck-inset-top`. Ver contrato. |
| `--pad-bottom` | Layout | `offset-bottom + (clamp(3.5rem, 8cqh, 5rem) − aire propio) + inset-bottom` | Margen inferior de la slide; suma `--deck-offset-bottom` y `--deck-inset-bottom`. |
| `--pad-top-narrow` | Layout | `offset-top + (4.2rem − aire propio) + 1.5rem + inset-top` | `pad-top` en decks angostos (≤ 860 px). |
| `--pad-bottom-narrow` | Layout | `offset-bottom + (4rem − aire propio) + inset-bottom` | `pad-bottom` en decks angostos (≤ 860 px). |
| `--eyebrow-top` | Layout | `offset-top + .5rem + inset-top` | Distancia del eyebrow al borde superior. |
| `--controls-top` | Layout | `(offset-top o clamp(1.2rem, 4cqh, 2.6rem)) + inset-top` | Distancia de los controles al borde superior. |
| `--hud-bottom` | Layout | `offset-bottom + inset-bottom` | Distancia del contador al borde inferior. |
| `--progress-h` | Layout | `3px` | Alto de la barra de progreso. |
| `--ease` | Movimiento | `cubic-bezier(.16, .84, .24, 1)` | Curva de entrada de contenido y máscaras. |
| `--ease-io` | Movimiento | `cubic-bezier(.76, 0, .24, 1)` | Curva de filetes y línea de tiempo. |
| `--dur-slide` | Movimiento | `.8s` | Duración de la transición entre slides. |
| `--dur-vary` | Movimiento | `.45s` | Transiciones de tamaño, color y espacio (al cambiar de variante o modo); `0s` las quita. |
| `--gap-x` | Cuadrícula | `clamp(2rem, 6cqw, 7rem)` | Separación horizontal entre columnas (1 y 2 columnas). |
| `--gap-x-dense` | Cuadrícula | `clamp(.6rem, 1.2cqw, 1.2rem)` | Separación horizontal con 3 y 4 columnas. |
| `--gap-y` | Cuadrícula | `clamp(.9rem, 2.2cqh, 1.6rem)` | Separación vertical entre filas. |
| `--gap-scale-compact` | Cuadrícula | `.45` | Factor de las separaciones con `density: compact`. |
| `--gap-scale-spacious` | Cuadrícula | `1.7` | Factor de las separaciones con `density: spacious`. |
| `--row-min` | Cuadrícula | `clamp(2.5rem, 7cqh, 4.5rem)` | Alto mínimo de una fila fijada; una fila vacía deja ese espacio. |
| `--stagger` | Movimiento | `80ms` | Retraso entre elementos que entran uno tras otro. |
| `--reveal-delay` | Movimiento | `240ms` | Retraso antes de que entre el contenido. |
| `--mask-delay` | Movimiento | `180ms` | Retraso antes de revelar las máscaras del título. |

### Colores

Se definen por modo (`colors.light` / `colors.dark`); los cinco primeros son obligatorios. `--cat-1` … `--cat-10` (`MAX_CATEGORIES`) son los colores de categoría del tema (ver «Categorías»). `--c` lo fija cada slide o tarjeta con `category`.

| Variable | Nombre en el tema | Por defecto | Para qué sirve |
|---|---|---|---|
| `--bg` | `bg` | obligatorio | Fondo. |
| `--ink` | `ink` | obligatorio | Texto y líneas fuertes. |
| `--accent` | `accent` | obligatorio | Marca: filete, números, detalles. |
| `--accent-surface` | `accentSurface` | obligatorio | Relleno: fondo de slide, tarjeta o caja con acento. |
| `--on-accent` | `onAccent` | obligatorio | Texto sobre `--accent-surface`. |
| `--muted` | `muted` | `color-mix(ink 62%, bg)` | Texto secundario. |
| `--faint` | `faint` | `color-mix(ink 45%, bg)` | Texto terciario. |
| `--tint` | `tint` | `color-mix(ink 5%, bg)` | Relleno sutil. |
| `--line` | `line` | `color-mix(ink 14%, bg)` | Líneas finas. |
| `--line-strong` | `lineStrong` | `color-mix(ink 32%, bg)` | Líneas marcadas. |

## Slides

Hay un solo tipo, `content` (todo lo que se ve: portada, sección, texto, cuadrícula…). Un componente registrado por el tema o el deck es el bloque `custom`.

Una `content` es un **encabezado** y unos **bloques** en una **cuadrícula** de hasta 4 columnas × 4 filas:

| Campo | Qué hace |
|---|---|
| `columns` | 1 a 4 (por omisión, 1) |
| `rows` | 1 a 4; por omisión, las que hagan falta |
| `eyebrow` | Línea superior, fija arriba: `index` (p. ej. el número de una sección), `text`, `minutes`, `mode`; todo opcional |
| `body[]` | Los bloques, el título incluido |

**El título es el bloque `heading`** (`title[]` una línea por elemento, `titleSize` `xl`/`lg`/`md`/`sm`, `subtitle`), como cualquier otro: se coloca, se ensancha (por omisión ocupa todas las columnas) y se mueve. Solo puede haber uno por slide (`SINGLE_BLOCK_KINDS`); se dibuja siempre primero para que sus máscaras entren antes que el resto. `slideTitle(slide)` devuelve sus líneas.

**Posición de un bloque:** `col` y `row` (desde 1) dicen dónde empieza; `span` cuántas columnas ocupa y `rowSpan` cuántas filas. Sin `col` y `row`, el bloque va a la primera celda libre donde cabe, por filas, de izquierda a derecha. `layoutContent(slide)` calcula la disposición completa y detecta bloques que se pisan o se salen de la cuadrícula (`validateDeck` los avisa); es la única fuente de la disposición. Las filas se comparten entre columnas: un bloque con `rowSpan` ocupa varias.

**Ancho de los bloques** (`BLOCK_SPAN`): `agenda` y `timeline` ocupan siempre todas las columnas. Los demás arrancan en 1 y se pueden ensanchar con `span` hasta su máximo (`person`, `qr`, `date-box`: 2; el resto: 4); nunca más que las columnas de la slide.

**Plantillas** (`SLIDE_TEMPLATES`): puntos de partida al agregar una slide —portada o cierre, sección, una columna, dos columnas, cuadrícula—. Fijan `columns` y el título (tamaño, ancho…) y después todo se edita igual: no hay un tipo que limite.

**Fondo de la slide** (`background`): una lista de capas, de atrás hacia adelante, detrás de todo el contenido. Cada capa es un archivo del deck (`src: 'assets/…'`; igual que `src` de `image` y `qr`, solo se admite un archivo del deck o `data:image/{png,jpeg,gif,webp,avif};base64,…`, nunca una URL externa) con su proporción (`ratio: '1000 / 1063'`), su `width` (% del ancho de la slide) y el punto donde cae: `x` e `y` (% de la slide) para el punto de la imagen que marcan `anchorX` y `anchorY` (% de la imagen, por omisión el centro). Con `mode: 'image'` se dibuja tal cual; con `mode: 'silhouette'` la imagen es una máscara y se pinta con un color del tema (`tint`: `ink`, `bg` o `accent`), así sigue el claro y el oscuro. `opacity` va de 0 a 100. Una capa puede pasarse del borde de la slide: se recorta.

Campos de la slide: `speaker` (una persona: nombre y rol), `tone` (`default`, `accent`, `inverse`), `category`, `density` (`normal`, `compact`), `style`, `notes`.

Los decks guardados con los tipos anteriores (`cover`, `section`, `stack`, `split`, `grid`) con `flow` o `newColumn`, con `title`/`subtitle`/`headerSpan` en la slide o con la slide `custom` se pasan con `migrateSlide`.

## Bloques

`heading` (con `icon` opcional: un cuadro con el icono, del color de la categoría, sobre el título), `note`, `list` (numerada o con viñetas, `size` `lg`/`md`, con icono y detalle; `plain: true` quita las viñetas y los números), `card` (con `category`, `tone`, `people`, `sources`), `person` (`plain: true` lo deja sin marco, como unos créditos), `figure`, `image`, `qr`, `countdown` (fecha **con zona horaria**), `notice`, `agenda` (ítems con `time`, `minutes`, `mode`, `speaker`; `type: 'break'` para descansos), `timeline`, `date-box`, `chips`, `custom`.

## Lo que decide el tema y no el contenido
Cómo se ve el modo de una slide (etiqueta Informar/Conversar/Decidir o solo reloj), si los títulos van en mayúsculas, el grosor de las líneas, si las formas son rectas o redondeadas, el estilo de las tarjetas. El contenido solo dice el dato (`mode: 'inform'`, `minutes: 10`).

## Descriptores de campos
`fields.constants.ts` describe cada campo de cada slide y bloque (tipo de control, etiqueta, si es obligatorio, valor de ejemplo). De ahí salen el formulario del editor, los elementos nuevos (`defaultBlock`, `defaultSlide`), los casos de prueba (`applyTestCase`: corto, largo, muchos, mínimo) y una prueba que comprueba que el renderizador dibuja cada campo que el esquema promete.

## Validación
`validateTheme(theme)` y `validateDeck(deck, theme)` devuelven una lista de `{path, message}` (vacía si todo está bien): tema con claro y oscuro completos, tokens conocidos, categorías únicas y ≤ 10; deck con tipos de slide y bloque conocidos, categorías dentro de las del tema, fechas con zona horaria, ids de slide únicos.

## Pendiente
- Más iconos en el registro (hoy: clock, mic, fork, hand, info) y los de Tabler que usen los decks migrados.
- Texto con énfasis (negrita) dentro del subtítulo, las notas y las listas: hoy el texto es plano.
- Bloques que se pueden fusionar o retirar (`chips` y `date-box` son candidatos).
- Agenda enlazada a colaboradocs (hoy el bloque `agenda` lleva los datos dentro).
