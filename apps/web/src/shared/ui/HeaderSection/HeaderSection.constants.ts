/** Cuántas capas de blur lleva el desvanecido. Es la única fuente: el CSS recibe `--layers` y `--layer` desde aquí. */
export const BLUR_LAYER_COUNT = 10;

/** 1, 2, … hasta `BLUR_LAYER_COUNT`: la capa `n` desenfoca `n` pasos y llega menos abajo. */
export const BLUR_LAYERS = Array.from(
  { length: BLUR_LAYER_COUNT },
  (_, index) => index + 1,
);
