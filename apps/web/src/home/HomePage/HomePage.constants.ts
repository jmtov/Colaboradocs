import type { HomeTab } from '@/shared/router/router';

/** El lugar de cada tab, de izquierda a derecha: decide hacia dónde se desliza el contenido al cambiar. */
export const TAB_ORDER: readonly HomeTab[] = [
  'documents',
  'decks',
  'tasks',
  'events',
  'labels',
];
