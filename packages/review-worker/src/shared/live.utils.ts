import type { LiveEvent } from '@colaboradocs/review-core';
import type { Context } from 'hono';
import type { AppEnv } from '@/shared/env.types';

/** El hub de la instancia; null si no está configurado (la web sigue sondeando). */
export function liveHub(env: AppEnv['Bindings']) {
  if (!env.LIVE) return null;
  return env.LIVE.get(env.LIVE.idFromName('hub'));
}

/** Avisa sin demorar la respuesta; que falle no daña lo que ya se guardó. */
export function emitLive(c: Context<AppEnv>, event: LiveEvent): void {
  const hub = liveHub(c.env);
  if (!hub) return;
  c.executionCtx.waitUntil(
    Promise.resolve(hub.broadcast(event)).catch((error: unknown) =>
      console.error('live broadcast failed', error),
    ),
  );
}
