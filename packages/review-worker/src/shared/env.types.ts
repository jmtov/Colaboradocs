import type { Reviewer } from '@colaboradocs/review-core';

export type Bindings = {
  DB: D1Database;
  /** Firma los tokens y sirve de pimienta del hash de los PIN. */
  TOKEN_SECRET: string;
};

export type Variables = {
  reviewer: Reviewer;
  /** El dispositivo del token con el que se pidió. */
  deviceId: string;
};

export type AppEnv = {
  Bindings: Bindings;
  Variables: Variables;
};
