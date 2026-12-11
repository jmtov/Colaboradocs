import type { HomeTab } from '@/shared/router/router';

/** El lugar de «Mías» y «Equipo», de izquierda a derecha. */
export const SCOPE_ORDER: Record<'mine' | 'team', number> = {
  mine: 0,
  team: 1,
};

/** El lugar de cada tab, de izquierda a derecha: decide hacia dónde se desliza el contenido al cambiar. */
export const TAB_ORDER: Record<HomeTab, number> = {
  documents: 0,
  decks: 1,
  tasks: 2,
  labels: 3,
};
