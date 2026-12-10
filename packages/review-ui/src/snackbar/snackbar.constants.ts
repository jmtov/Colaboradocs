import type { SnackbarTone } from './snackbar.types';

/** Cuánto dura cada aviso, en ms: un error se lee con más calma. */
export const SNACKBAR_MS: Record<SnackbarTone, number> = {
  info: 4_000,
  success: 4_000,
  error: 6_000,
};

/** Cuántos caben a la vez; al llegar otro, sale el más viejo. */
export const MAX_SNACKBARS = 3;
