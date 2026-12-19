/**
 * Impresión (una slide por página) del documento autónomo. Vive aquí y no en la hoja base porque `@page` no
 * se puede acotar a una raíz: solo el documento suelto, que es dueño de la página, lo lleva. (El paso 5
 * del plan rehace el export; esto mantiene el PDF de siempre con el carril nuevo.)
 * Sin contenedor (`container-type: normal`), `cqw/cqh` miden la página de impresión: lo mismo que medían `vw/vh`.
 */
export const PRINT_CSS = `
@page { size: 13.333in 7.5in; margin: 0; }
@media print {
  * { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  html, body { height: auto !important; overflow: visible !important; }
  .deck-root { container-type: normal !important; position: static !important; width: auto !important; height: auto !important; overflow: visible !important; }
  .deck-root .deck-track { display: block !important; height: auto !important; overflow: visible !important; }
  .deck-root .progress, .deck-root .hud, .deck-root .nav, .deck-root .controls { display: none !important; }
  .deck-root .slide::before, .deck-root .slide::after { display: none !important; }
  .deck-root .mq-copy { display: none; } .deck-root .mq-text { white-space: normal; }
  /* En papel cada slide es una página: el fondo, el eyebrow y el speaker se anclan a su página, no a la pantalla. */
  .deck-root .bg { position: absolute !important; inset: 0 !important; height: auto !important; margin: 0 !important; }
  .deck-root .eyebrow { position: absolute !important; top: var(--eyebrow-top); left: var(--pad-x); right: var(--pad-x); height: auto !important; margin: 0 !important; }
  .deck-root .speaker { position: absolute !important; left: calc(var(--pad-x) + 10ch); right: var(--pad-x); bottom: var(--hud-bottom); margin: 0 !important; }
  .deck-root .pg { display: block; position: absolute; left: var(--pad-x); bottom: var(--hud-bottom); z-index: 3; font: 400 var(--text-hud)/1 var(--font-mono); color: var(--muted); font-variant-numeric: tabular-nums; }
  .deck-root .countdown { display: none !important; }
  .deck-root .hand { animation: none !important; translate: none !important; }
  .deck-root .slide, .deck-root .slide.is-active { position: relative !important; width: 13.333in !important; height: 7.5in !important; display: flex !important; opacity: 1 !important; transition: none !important; break-after: page !important; break-inside: avoid; overflow: hidden; }
  .deck-root .deck-track > .slide:last-of-type { break-after: auto !important; }
  .deck-root [data-r], .deck-root .is-active [data-r], .deck-root .mask > span, .deck-root .is-active .mask > span { opacity: 1 !important; transform: none !important; transition: none !important; }
  .deck-root .rule { width: var(--rule-w) !important; transition: none !important; }
  .deck-root .slide, .deck-root .slide * { transition: none !important; }
  .deck-root .timeline::before { transform: none !important; transition: none !important; }
}
`;
