/** Una fila de actividad: quién hizo qué, sobre qué texto, qué dijo y dónde. Todo es opcional. */
export type FeedEntry = {
  /** Cuántas cosas nuevas trae; sin esto o con 0, ya visto. */
  unread?: number;
  authorId?: string;
  authorName?: string;
  authorAvatarAt?: string | null;
  /** Qué hizo, a continuación del nombre. */
  action?: string;
  at?: string;
  /** El pedazo de documento donde se comentó. */
  quote?: string;
  /** Lo principal. */
  text?: string;
  /** Dónde pasó. */
  context?: string;
};
