import type { Reviewer } from '@colaboradocs/review-core';
import type { LiveHub } from './live.hub';

export type Bindings = {
  DB: D1Database;
  /** Firma los tokens y sirve de pimienta del hash de los PIN. */
  TOKEN_SECRET: string;
  /** Cifra los datos personales de los eventos. Sin él, no se leen ni se guardan. */
  DATA_KEY?: string;
  /** Conexiones en vivo. Opcional: sin él, la web sondea. */
  LIVE?: DurableObjectNamespace<LiveHub>;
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
