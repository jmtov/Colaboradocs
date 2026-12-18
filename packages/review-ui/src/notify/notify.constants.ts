import type { NoticeTone } from './notify.types';

/** Cuánto dura cada aviso, en ms: un error se lee con más calma. */
export const NOTICE_MS: Record<NoticeTone, number> = {
  info: 4_000,
  success: 4_000,
  error: 6_000,
};

/** Cuántos caben a la vez; al llegar otro, sale el más viejo. */
export const MAX_NOTICES = 3;
