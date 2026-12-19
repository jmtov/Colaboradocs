/**
 * Ancho de pantalla por debajo del cual las hojas del editor (lista y campos) salen de abajo, a pantalla
 * completa y con velo. Desde ahí salen por la derecha, sin velo, y la vista previa de atrás sigue usable.
 */
export const NARROW_MAX_WIDTH_PX = 1099;

/** La media query de la pantalla angosta, para `useMediaQuery` (solo decide cómo sale la hoja). */
export const NARROW_QUERY = `(max-width: ${NARROW_MAX_WIDTH_PX}px)`;
