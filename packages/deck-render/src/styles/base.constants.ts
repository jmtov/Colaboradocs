/*
 * CSS base de todos los decks. No define colores ni medidas: todo sale de las variables que genera
 * `styleToCss` (tema, variante, deck). Los componentes registrados traen su propio CSS.
 * Todo cuelga de la raíz `.deck-root`: nada de `:root`, `html`, `body` ni `*` sueltos, así que se puede
 * montar dentro de una página sin tocarla. La raíz es un contenedor (`container-type: size`): las unidades
 * `cqw/cqh/cqmin` y `@container` miden el área del deck, no la pantalla.
 * No lleva comillas invertidas ni `${`: se escribe como texto plano.
 */
export const BASE_CSS = `
/* Variables tipadas: se resuelven en el elemento que las declara (ver .figure-wrap). El nombre lleva prefijo para no chocar con la página. */
@property --deck-fig-max { syntax: "<length>"; inherits: true; initial-value: 0px; }
@property --deck-fig-unit-max { syntax: "<length>"; inherits: true; initial-value: 0px; }
@property --deck-fig-caption { syntax: "<length>"; inherits: true; initial-value: 0px; }

/* ---------- Raíz ---------- */
/* all: initial: nada de la página (interlineado, tamaño, tipografía) se hereda al deck. Las variables no se ven afectadas. */
.deck-root {
  all: initial; display: block; position: relative; width: 100%; height: 100%; overflow: hidden; container-type: size;
  background: var(--bg); color: var(--ink); font-family: var(--font-sans); -webkit-font-smoothing: antialiased;
  --surface-inverse: var(--ink); --on-inverse: var(--bg);
  /* --safe-*: no se declaran aquí; la raíz hereda las de la página (el documento suelto las define con env()). */
  /* Transición de lo que cambia al elegir otra variante o modo: tamaños, colores y espacios. */
  --vary: font-size var(--dur-vary) var(--ease), color var(--dur-vary) var(--ease), background-color var(--dur-vary) var(--ease), border-color var(--dur-vary) var(--ease), border-width var(--dur-vary) var(--ease), padding var(--dur-vary) var(--ease), gap var(--dur-vary) var(--ease), margin var(--dur-vary) var(--ease);
}
/* La raíz recibe el foco para el teclado (flechas, espacio): sin aro sobre toda la slide. */
.deck-root:focus { outline: none; }
/* :where deja estas reglas con la especificidad de siempre (la de * y h1), para que las clases del deck las sigan ganando. */
:where(.deck-root), :where(.deck-root) *, :where(.deck-root) *::before, :where(.deck-root) *::after { box-sizing: border-box; }
:where(.deck-root) :is(h1, h2, h3, p) { margin: 0; }

/* ---------- Carril: cada slide es una página que se desliza en horizontal ---------- */
.deck-root .deck-track { display: flex; height: 100%; overflow-x: auto; overflow-y: hidden; overscroll-behavior-x: contain; scroll-snap-type: x mandatory; scrollbar-width: none; }
.deck-root .deck-track::-webkit-scrollbar { display: none; }
.deck-root .slide {
  /* Alto y relleno vertical de la página; en pantallas angostas cambian (más abajo). Los usan el relleno y las piezas pegadas. */
  --slide-pt: var(--pad-top); --slide-pb: var(--pad-bottom);
  position: relative; isolation: isolate; flex: none; width: 100%; height: 100%; display: flex; flex-direction: column;
  scroll-snap-align: start; scroll-snap-stop: always;
  /* Si el contenido no cabe (pantalla chica o baja), la slide se desplaza; la barra no se ve para no estorbar a la entrada animada. */
  overflow-y: auto; overflow-x: hidden; scrollbar-width: none;
  /* Solo el eje vertical se contiene: en el horizontal el gesto pasa al carril (con contain en ambos, una slide con scroll vertical no dejaba avanzar). */
  overscroll-behavior-y: contain; touch-action: pan-x pan-y;
  padding: var(--slide-pt) var(--pad-x) var(--slide-pb); background: var(--bg); color: var(--ink);
  transition: var(--vary);
}
.deck-root .slide::-webkit-scrollbar { display: none; }
/* Centrado seguro: con espacio sobra a los dos lados (queda al centro); sin él, empieza arriba y se desplaza. Con justify-content: center se cortaría el principio. */
.deck-root .slide > .content { margin-block: auto; }
/*
 * Lo que antes era fixed a la pantalla (degradados, fondo, eyebrow, speaker) ahora va sticky dentro de la slide, que es quien se
 * desplaza: no se va con el contenido y no ocupa sitio en el flujo. Cada pieza se sube o se baja con márgenes negativos hasta el
 * borde de la slide y el otro margen deja el flujo como estaba. El relleno de la slide sí cuenta para sticky (el borde de referencia es
 * el del contenido), por eso cada desplazamiento (top/bottom) resta el relleno.
 * Degradado arriba, del color de fondo de la slide: el eyebrow queda fijo y el contenido se desvanece bajo él.
 */
.deck-root .slide::before { content: ""; position: sticky; top: calc(var(--slide-pt) * -1); z-index: 1; flex: none; height: calc(var(--pad-top) + 1rem); margin: calc(var(--slide-pt) * -1) calc(var(--pad-x) * -1) calc(var(--slide-pt) - var(--pad-top) - 1rem); background: linear-gradient(to top, transparent, var(--bg) 65%); pointer-events: none; }
/* Degradado al pie: avisa que hay más contenido debajo y deja leer el contador. Sobre el contenido y bajo el eyebrow y el speaker. */
.deck-root .slide::after { content: ""; position: sticky; bottom: calc(var(--slide-pb) * -1); z-index: 1; flex: none; height: calc(var(--pad-bottom) + 2rem); margin: calc(var(--slide-pb) - var(--pad-bottom) - 2rem) calc(var(--pad-x) * -1) calc(var(--slide-pb) * -1); background: linear-gradient(to bottom, transparent, var(--bg) 65%); pointer-events: none; }

/* Fondo de la slide: capas detrás de todo el contenido, sin bloquear clics. Cada capa se coloca con variables (% de la slide). */
.deck-root .bg { position: sticky; top: calc(var(--slide-pt) * -1); z-index: -1; flex: none; height: 100cqh; margin: calc(var(--slide-pt) * -1) calc(var(--pad-x) * -1) calc(var(--slide-pt) - 100cqh); overflow: hidden; pointer-events: none; }
.deck-root .bg-layer {
  position: absolute; left: calc(var(--x) * 1%); top: calc(var(--y) * 1%); width: calc(var(--w) * 1%); aspect-ratio: var(--ratio);
  transform: translate(calc(var(--ax) * -1%), calc(var(--ay) * -1%)); opacity: var(--o);
  background: var(--src) center / 100% 100% no-repeat;
}
.deck-root .bg-layer.is-silhouette { background: var(--tint); -webkit-mask: var(--src) center / 100% 100% no-repeat; mask: var(--src) center / 100% 100% no-repeat; }

.deck-root .heading-badge { margin-bottom: clamp(.6rem, 1.6cqh, 1.2rem); }

/* Tono de la slide: el relleno de acento o la inversión de claro/oscuro. Se vuelven a declarar los derivados para que se recalculen aquí. */
.deck-root .tone-accent, .deck-root .tone-inverse {
  --muted: color-mix(in srgb, var(--ink) 62%, var(--bg));
  --faint: color-mix(in srgb, var(--ink) 45%, var(--bg));
  --tint: color-mix(in srgb, var(--ink) 8%, var(--bg));
  --line: color-mix(in srgb, var(--ink) 18%, var(--bg));
  --line-strong: color-mix(in srgb, var(--ink) 38%, var(--bg));
}
.deck-root .tone-accent { --bg: var(--accent-surface); --ink: var(--on-accent); --accent: var(--on-accent); }
.deck-root .tone-inverse { --bg: var(--surface-inverse); --ink: var(--on-inverse); --accent: var(--on-inverse); }

/* Todo lo de dentro de una slide anima su cambio de variante; lo que tiene entrada propia suma var(--vary) a su lista. */
.deck-root .slide * { transition: var(--vary); }
.deck-root [data-r] { opacity: 0; transform: translateY(28px); transition: opacity .4s ease, transform .4s ease, var(--vary); }
.deck-root .is-active [data-r] { opacity: 1; transform: none; transition: opacity .7s ease, transform .9s var(--ease), var(--vary); transition-delay: calc(var(--i, 0) * var(--stagger) + var(--reveal-delay)); }
.deck-root [data-r="scale"] { transform: scale(.9); }
.deck-root .mask { display: block; overflow: hidden; padding-bottom: .1em; margin-bottom: -.1em; }
.deck-root .mask > span { display: block; transform: translateY(110%); transition: transform .5s ease; }
.deck-root .is-active .mask > span { transform: none; transition: transform .95s var(--ease); transition-delay: calc(var(--i, 0) * var(--stagger) + var(--mask-delay)); }
.deck-root .rule { height: 0; width: 0; border-top: var(--rule-h) solid var(--accent); margin: clamp(1.1rem, 3cqh, 2rem) 0; transition: width .4s ease, border-color var(--dur-vary) var(--ease), border-width var(--dur-vary) var(--ease); }
.deck-root .is-active .rule { width: var(--rule-w); transition: width .9s var(--ease-io) .4s, border-color var(--dur-vary) var(--ease), border-width var(--dur-vary) var(--ease); }
/* La categoría de la slide colorea el filete, el borde de las personas y el cuadro de los iconos; nunca el texto. */
.deck-root .slide.has-category .rule { border-top-color: var(--c); }

/* ---------- Tipografía ---------- */
.deck-root h1, .deck-root h2, .deck-root h3, .deck-root p { margin: 0; }
.deck-root .title { font-family: var(--font-title); font-weight: var(--title-weight); letter-spacing: var(--title-tracking); line-height: var(--title-leading); text-transform: var(--title-transform); }
.deck-root .t-xl { font-size: var(--h1); } .deck-root .t-lg { font-size: var(--h1-lg); } .deck-root .t-md { font-size: var(--h1-md); } .deck-root .t-sm { font-size: var(--h2); }
/* Fijo arriba mientras la slide se desplaza: «sticky» sin ocupar sitio (alto 0; los márgenes lo devuelven a su lugar en el flujo). El contenido se desvanece bajo él. */
.deck-root .eyebrow {
  position: sticky; top: calc(var(--eyebrow-top) - var(--slide-pt)); z-index: 3; flex: none; height: 0; margin: calc(var(--eyebrow-top) - var(--slide-pt)) 0 calc(var(--slide-pt) - var(--eyebrow-top)); display: flex; flex-wrap: wrap; align-items: center; gap: .7em 1.3em;
  font: 500 var(--text-eyebrow)/1 var(--eyebrow-font); letter-spacing: var(--eyebrow-tracking); text-transform: var(--eyebrow-transform); color: var(--muted);
}
.deck-root .eyebrow b { color: var(--accent); font-weight: 500; }
.deck-root .eyebrow .t { display: inline-flex; align-items: center; gap: .45em; color: var(--ink); line-height: 1; white-space: nowrap; }
.deck-root .eyebrow .t svg { width: 1.15em; height: 1.15em; }
.deck-root .eyebrow .mode { display: var(--eyebrow-mode-display); align-items: center; white-space: nowrap; padding: .35em .9em; border: 2px solid var(--ink); border-radius: var(--radius-pill); color: var(--ink); font-weight: 700; }
/* El texto de una línea (eyebrow o speaker) ocupa lo que quede (mínimo 8ch); en el eyebrow, si no hay más sitio, el modo y el tiempo pasan a la línea de abajo. Si el texto no cabe, se desliza. */
.deck-root .mq { flex: 1 1 8ch; min-width: 0; overflow: hidden; /* aire para que el recorte no corte las letras con cola (g, p, y) */ padding-block: .2em; margin-block: -.2em; }
/* Flex de bloque, no en línea: en línea, el contenedor sumaría el hueco de debajo de la línea base y el texto quedaría más arriba que sus vecinos. */
.deck-root .mq-track { display: flex; gap: 2rem; width: max-content; flex: none; }
.deck-root .mq-track.run { animation: deck-mq-scroll var(--mq-dur, 8s) linear 1; }
.deck-root .mq-text { white-space: nowrap; }
@keyframes deck-mq-scroll { to { transform: translateX(calc(-1 * var(--mq-dist, 0px))); } }
.deck-root .eyebrow .mode[data-mode="decide"] { background: var(--ink); color: var(--bg); }
.deck-root .eyebrow .mode[data-mode="discuss"] { border-style: dashed; }
.deck-root .lede { font-size: var(--text-lede); line-height: 1.25; color: var(--muted); max-width: 34ch; }
.deck-root .lede b { color: var(--ink); font-weight: 600; }
.deck-root .mono { font: 500 var(--text-mono)/1.3 var(--font-mono); letter-spacing: .04em; color: var(--muted); }
.deck-root .note { font: 400 var(--text-note)/1.4 var(--font-mono); color: var(--muted); border-top: var(--line-w) var(--line-style) var(--line-strong); padding-top: .9rem; max-width: 60ch; }

/* ---------- Layouts ---------- */
.deck-root .compact { --gap-scale: var(--gap-scale-compact); } .deck-root .spacious { --gap-scale: var(--gap-scale-spacious); }
.deck-root .content { display: grid; grid-template-columns: repeat(var(--cols, 1), minmax(0, 1fr)); grid-template-rows: repeat(var(--rows, 1), auto); column-gap: calc(var(--gap-x) * var(--gap-scale, 1)); row-gap: calc(var(--gap-y) * var(--gap-scale, 1)); align-items: start; }
.deck-root .content.cols-3, .deck-root .content.cols-4 { column-gap: calc(var(--gap-x-dense) * var(--gap-scale, 1)); }
.deck-root .content > .cell { min-width: 0; display: flex; flex-direction: column; gap: calc(var(--gap-y) * var(--gap-scale, 1)); }
.deck-root .content > .cell.head { display: block; }
.deck-root .content > .cell.grow { align-self: stretch; }
.deck-root .content > .cell.grow > * { flex: 1; align-self: stretch; }

/* ---------- Vista previa del editor: «ver celdas» (nunca en el deck ni en el PDF) ---------- */
.deck-root.show-cells .content { outline: 1px dashed rgb(220 38 38 / .35); outline-offset: 6px; }
.deck-root.show-cells .content > .cell { position: relative; outline: 1px solid rgb(220 38 38 / .5); outline-offset: 2px; background: rgb(220 38 38 / .05); }
.deck-root[data-preview] .content > .cell { position: relative; cursor: pointer; }
.deck-root .cell-delete { all: unset; box-sizing: border-box; position: absolute; top: 4px; right: 4px; z-index: 3; display: none; place-items: center; width: 2.2em; height: 2.2em; border-radius: var(--radius-badge); background: #b3261e; color: #fff; font-size: var(--text-hud); cursor: pointer; }
.deck-root .cell-delete svg { width: 1.2em; height: 1.2em; }
.deck-root .cell-delete:hover { background: #8c1d18; }
.deck-root .content > .cell:hover > .cell-delete, .deck-root .content > .cell.hl > .cell-delete { display: grid; }
.deck-root .cell.add { min-height: var(--row-min); }
.deck-root .add-cell { all: unset; box-sizing: border-box; display: grid; place-items: center; width: 100%; height: 100%; min-height: var(--row-min); border: 2px dashed var(--line-strong); border-radius: var(--radius-card); color: var(--muted); font-size: var(--text-hud); cursor: pointer; }
.deck-root .add-cell:hover { border-style: solid; color: var(--ink); background: var(--tint); }
.deck-root .content > .cell.hl { outline: 2px solid rgb(220 38 38 / .9); outline-offset: 2px; background: rgb(220 38 38 / .1); }
.deck-root.show-cells [data-cell]::before { content: attr(data-cell); position: absolute; top: 0; right: 0; z-index: 2; padding: .1em .4em; background: rgb(220 38 38 / .85); color: #fff; font: 500 var(--text-hud)/1.2 var(--font-mono); pointer-events: none; }

/* ---------- Bloques ---------- */
.deck-root .list { list-style: none; padding: 0; margin: 0; display: flex; flex-direction: column; gap: clamp(.7rem, 2cqh, 1.4rem); }
.deck-root .list li { display: grid; grid-template-columns: 2.4ch 1fr; gap: .3em 1rem; align-items: baseline; font-size: var(--text-list); line-height: 1.2; font-weight: 500; letter-spacing: -.015em; }
.deck-root .list li::before { content: attr(data-n); font: 500 var(--text-index) var(--font-mono); color: var(--accent); }
.deck-root .list li.has-icon { grid-template-columns: 2.4ch auto 1fr; }
.deck-root .list.plain li { grid-template-columns: 1fr; } .deck-root .list.plain li::before { content: none; } .deck-root .list.plain li.has-icon { grid-template-columns: auto 1fr; }
.deck-root .list li small { display: block; margin-top: .3em; font-size: var(--text-list-detail); line-height: 1.3; color: var(--muted); font-weight: 400; letter-spacing: 0; }
.deck-root .list.size-md li { font-size: var(--text-list-md); }
.deck-root .list.size-md li small { font-size: var(--text-list-md-detail); }
.deck-root .li-icon { align-self: start; display: grid; place-items: center; height: 1.2em; }
.deck-root .li-icon svg { width: .9em; height: .9em; }
.deck-root .compact .list { gap: clamp(.5rem, 1.6cqh, 1rem); } .deck-root .compact .list li { font-size: var(--text-list-compact); } .deck-root .compact .list li small { font-size: var(--text-list-detail-compact); }

.deck-root .card { border: var(--line-w) solid var(--line-strong); border-radius: var(--radius-card); padding: clamp(1rem, 2cqw, 1.8rem); display: flex; flex-direction: column; gap: .8rem; background: var(--bg); color: var(--ink); }
.deck-root .compact .card { gap: .35rem; padding: clamp(.7rem, 1.4cqw, 1.2rem); }
.deck-root .card .top { display: flex; align-items: center; justify-content: space-between; gap: 1rem; }
.deck-root .card .k { font: 500 var(--text-card-kicker) var(--font-mono); color: var(--muted); }
.deck-root .card h3 { font-size: var(--text-card-title); line-height: 1.1; letter-spacing: -.025em; font-weight: 600; }
.deck-root .compact .card h3 { font-size: var(--text-card-title-compact); }
.deck-root .card p { font-size: var(--text-card-text); line-height: 1.4; color: var(--muted); }
.deck-root .card .who { margin-top: auto; padding-top: .8rem; border-top: var(--line-w) var(--line-style) var(--line-strong); font: 500 var(--text-card-footer)/1.3 var(--font-mono); color: var(--ink); }
.deck-root .card .people { display: grid; gap: .6rem; }
.deck-root .card .people .p { display: flex; flex-wrap: wrap; align-items: baseline; column-gap: .7rem; }
.deck-root .card.has-category { --accent: var(--c); border-top: 5px solid var(--c); }
.deck-root .card.tone-accent { border-color: transparent; }
.deck-root .srcs { list-style: none; margin: auto 0 0; padding: .9rem 0 0; border-top: var(--line-w) solid var(--line-strong); display: grid; gap: .6rem; font-size: var(--text-source); line-height: 1.35; color: var(--muted); }
.deck-root .srcs b { margin-right: .45em; font-size: var(--text-source-label); letter-spacing: .06em; text-transform: uppercase; padding: .12rem .5rem; border: 1.5px solid var(--ink); border-radius: var(--radius-badge); color: var(--ink); }
.deck-root .badge { display: grid; place-items: center; box-sizing: content-box; width: clamp(1.4rem, 2.4cqw, 2.4rem); height: clamp(1.4rem, 2.4cqw, 2.4rem); padding: clamp(.4rem, .65cqw, .65rem); flex: none; background: color-mix(in srgb, var(--c, var(--accent)) 12%, var(--bg)); border: 1px solid color-mix(in srgb, var(--c, var(--accent)) 50%, var(--bg)); color: color-mix(in srgb, var(--c, var(--accent)) 70%, var(--ink)); border-radius: var(--radius-badge); }
.deck-root .badge svg { width: 100%; height: 100%; display: block; }
.deck-root .compact .badge { width: clamp(1.1rem, 1.8cqw, 1.8rem); height: clamp(1.1rem, 1.8cqw, 1.8rem); padding: clamp(.35rem, .5cqw, .5rem); }

.deck-root .person { border: var(--line-w) solid var(--line-strong); border-radius: var(--radius-card); padding: clamp(1rem, 1.8cqw, 1.6rem); display: grid; gap: .4rem; align-self: start; }
.deck-root .has-category .person { border-top: 5px solid var(--c); }
.deck-root .person.plain, .deck-root .has-category .person.plain { border: 0; padding: 0; }
.deck-root .person .name { font-size: var(--text-person-name); font-weight: 600; letter-spacing: -.025em; line-height: 1.1; }
.deck-root .person .role { font-size: var(--text-person-role); color: var(--muted); }

/* La cifra se ajusta al ancho de su caja (100cqw = la caja) sin pasar del tamaño del tema. El tamaño del tema va en cq (el área del deck): como variable tipada (@property, al principio de la hoja) se resuelve aquí, en el elemento, y no en sus hijos, donde cq midería la caja de la cifra. */
.deck-root .figure-wrap { container-type: inline-size; min-width: 0; --deck-fig-max: var(--text-figure); --deck-fig-unit-max: var(--text-figure-unit); --deck-fig-caption: var(--text-figure-caption); --fig-size: min(var(--deck-fig-max), calc(100cqw / var(--fig-em, 3))); --fig-unit: min(var(--deck-fig-unit-max), calc(26cqw / var(--fig-em, 3))); }
.deck-root .figure { font: 800 var(--fig-size)/.8 var(--font-title); letter-spacing: -.07em; font-variant-numeric: tabular-nums; }
.deck-root .figure small { font-size: var(--fig-unit); letter-spacing: -.02em; font-weight: 700; margin-left: .1em; }
.deck-root .figure-caption { font-size: var(--deck-fig-caption); color: var(--muted); margin-top: .6rem; }
.deck-root .frame { position: relative; margin: 0; overflow: hidden; border: 1.5px solid var(--ink); border-radius: var(--radius-frame); aspect-ratio: var(--ratio, 4 / 3); max-height: 70cqh; }
.deck-root .frame.plain { border: 0; }
.deck-root .frame img { width: 100%; height: 100%; object-fit: cover; display: block; }

.deck-root .qrcol { display: grid; gap: 1rem; justify-items: center; }
.deck-root .qrbox { width: min(38cqh, 30cqw); aspect-ratio: 1; border: var(--line-w) solid var(--line-strong); background: #fff; padding: .7rem; }
.deck-root .qrbox img { width: 100%; height: 100%; display: block; }
.deck-root .qrlink { font: 500 var(--text-qr-link) var(--font-mono); color: var(--ink); text-decoration: none; }
.deck-root .countdown { font: 500 var(--text-countdown) var(--font-mono); font-variant-numeric: tabular-nums; letter-spacing: -.02em; }
.deck-root .countdown[hidden] { display: none; }
.deck-root .notice { display: flex; align-items: center; gap: .8rem; padding: .7rem 1rem; background: var(--tint); border: var(--line-w) var(--line-style) var(--line-strong); border-radius: var(--radius-card); font-size: var(--text-notice); line-height: 1.35; color: var(--muted); }
.deck-root .notice svg { width: 1.3em; height: 1.3em; flex: none; }

.deck-root .agenda { display: grid; grid-template-columns: 1fr 1fr; gap: 0 clamp(2rem, 5cqw, 6rem); align-items: stretch; }
.deck-root .agenda.cols-1 { grid-template-columns: 1fr; }
.deck-root .agenda ol { list-style: none; padding: 0; margin: 0; display: flex; flex-direction: column; }
.deck-root .agenda li { display: grid; grid-template-columns: 5.2ch 1fr; gap: 1rem; align-items: baseline; padding: clamp(.45rem, 1.5cqh, .95rem) 0; border-bottom: var(--line-w) var(--line-style) var(--line-strong); font-size: var(--text-agenda); font-weight: 500; line-height: 1.15; letter-spacing: -.01em; }
.deck-root .agenda .h { font: 500 var(--text-agenda-time) var(--font-mono); color: var(--accent); font-variant-numeric: tabular-nums; }
.deck-root .agenda small { display: block; font: 400 var(--text-agenda-detail) var(--font-mono); color: var(--muted); margin-top: .3em; letter-spacing: .02em; }
.deck-root .agenda li.has-icon { grid-template-columns: 5.2ch 1fr auto; align-items: center; }
.deck-root .agenda li svg { width: 1.2em; height: 1.2em; color: var(--muted); }
.deck-root .agenda li.highlight { background: var(--tint); border: var(--line-w) var(--line-style) var(--line-strong); border-radius: var(--radius-card); padding: clamp(.3rem, 1cqh, .6rem) 1rem; margin: 0 -1rem; }
.deck-root .agenda li.last-highlight { margin-top: .5rem; }
/* La línea del ítem de arriba no se dobla con el borde del descanso. */
.deck-root .agenda li:has(+ .highlight) { border-bottom-color: transparent; }

.deck-root .timeline { position: relative; display: grid; grid-auto-flow: column; grid-auto-columns: 1fr; margin-top: clamp(2rem, 6cqh, 4rem); }
.deck-root .timeline::before { content: ""; position: absolute; left: 0; right: 0; top: .55rem; height: 2px; background: var(--ink); transform: scaleX(0); transform-origin: left; transition: transform .4s ease; }
.deck-root .is-active .timeline::before { transform: none; transition: transform 1.8s var(--ease-io) .4s; }
.deck-root .event { padding-right: 1rem; }
.deck-root .event::before { content: ""; display: block; width: 1.1rem; height: 1.1rem; border-radius: 50%; background: var(--ink); margin-bottom: 1.4rem; position: relative; }
.deck-root .event.hollow::before { background: var(--bg); border: 2px solid var(--ink); }
.deck-root .event .d { font-size: var(--text-event-date); font-weight: 800; letter-spacing: -.03em; line-height: 1; }
.deck-root .event .w { font-size: var(--text-event-text); color: var(--muted); margin-top: .5rem; line-height: 1.3; }
.deck-root .event .w b { color: var(--ink); font-weight: 600; display: block; font-size: var(--text-event-title); margin-bottom: .15em; }
.deck-root .datebox { flex: none; background: var(--accent-surface); color: var(--on-accent); display: flex; flex-direction: column; align-items: center; justify-content: center; gap: .2rem; padding: clamp(.9rem, 2cqh, 1.6rem) clamp(1rem, 2cqw, 2rem); min-width: clamp(6rem, 10cqw, 10rem); border-radius: var(--radius-card); }
.deck-root .datebox .d { font: 800 var(--text-datebox-day)/.9 var(--font-title); letter-spacing: -.03em; }
.deck-root .datebox .m { font-size: var(--text-datebox-month); font-weight: 800; text-transform: uppercase; letter-spacing: .06em; }
.deck-root .chips { display: flex; flex-wrap: wrap; gap: .6rem; }
.deck-root .chip { font-size: var(--text-chip); font-weight: 600; padding: .5em 1.1em; border-radius: var(--radius-pill); border: 1.5px solid var(--ink); }
.deck-root .chip.solid { background: var(--ink); color: var(--bg); } .deck-root .chip.dashed { border-style: dashed; }

/* Fijo abajo mientras la slide se desplaza (junto al contador): «sticky» sin ocupar sitio; el margen superior lo coloca a la altura del contador y el inferior devuelve al flujo lo que sumó. */
.deck-root .speaker { position: sticky; bottom: calc(var(--hud-bottom) - var(--slide-pb)); z-index: 3; flex: none; display: flex; align-items: center; gap: .5em; height: 1em; margin: calc(var(--slide-pb) - var(--hud-bottom) - 1em) 0 calc(var(--hud-bottom) - var(--slide-pb)) 10ch; font: 400 var(--text-speaker)/1 var(--font-mono); color: var(--muted); }
.deck-root .speaker b { font-weight: 500; color: var(--ink); }
.deck-root .speaker svg { flex: none; width: 1.15em; height: 1.15em; color: var(--ink); }
.deck-root .pg { display: none; }

/* ---------- HUD (dentro de la raíz, sobre el carril) ---------- */
.deck-root .progress { position: absolute; top: 0; left: 0; height: var(--progress-h); width: 100%; z-index: 10; }
.deck-root .progress i { display: block; height: 100%; width: 100%; background: var(--accent); transform: scaleX(0); transform-origin: left; transition: transform var(--dur-slide) var(--ease); }
.deck-root .hud { position: absolute; left: var(--pad-x); right: var(--pad-x); bottom: var(--hud-bottom); z-index: 10; display: flex; justify-content: space-between; align-items: center; font: 400 var(--text-hud)/1 var(--font-mono); color: var(--muted); font-variant-numeric: tabular-nums; pointer-events: none; }
.deck-root .controls { position: absolute; top: var(--controls-top); right: var(--pad-x); z-index: 11; display: flex; gap: 1.4rem; align-items: center; font: 400 var(--text-controls) var(--font-mono); color: var(--muted); opacity: 0; pointer-events: none; transition: opacity .25s ease; }
.deck-root .controls kbd { font: inherit; border: 1px solid var(--line-strong); padding: .05em .5em; color: var(--ink); }
.deck-root.is-top .controls { opacity: 1; pointer-events: auto; }
.deck-root .nav { position: absolute; inset: 0; z-index: 5; display: grid; grid-template-columns: 1fr 3fr; pointer-events: none; }
.deck-root .nav button, .deck-root .themebtn { all: unset; cursor: pointer; }

@container (max-width: 860px) {
  .deck-root .agenda { grid-template-columns: 1fr; }
  .deck-root .content { grid-template-columns: minmax(0, 1fr); }
  .deck-root .content > .cell { grid-column: 1 / -1 !important; grid-row: auto !important; }
  .deck-root .timeline { grid-auto-flow: row; row-gap: 1.5rem; } .deck-root .timeline::before { display: none; }
  .deck-root .slide { --slide-pt: var(--pad-top-narrow); --slide-pb: var(--pad-bottom-narrow); }
  .deck-root .controls span { display: none; }
}

@media (prefers-reduced-motion: reduce) {
  .deck-root { --vary: color 0s; }
  .deck-root .mq-text { white-space: normal; }
  .deck-root [data-r], .deck-root .is-active [data-r], .deck-root .mask > span, .deck-root .is-active .mask > span { transform: none; transition: opacity .3s ease; }
  .deck-root .rule, .deck-root .is-active .rule { width: var(--rule-w); transition: none; }
  .deck-root .timeline::before, .deck-root .is-active .timeline::before { transform: none; transition: none; }
}
`;
