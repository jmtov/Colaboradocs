import { createMiddleware } from 'hono/factory';
import type { AppEnv } from '@/shared/env.types';
import { errorResponse } from '@/shared/http.utils';
import {
  findStoredResponse,
  storeResponse,
} from '@/shared/idempotency.queries';

export const IDEMPOTENCY_HEADER = 'Idempotency-Key';

/** Un UUID o algo parecido: corto, sin espacios ni símbolos raros. */
const KEY_PATTERN = /^[A-Za-z0-9_-]{8,64}$/;

/**
 * Hace seguro reenviar una escritura. Con `Idempotency-Key`, la primera respuesta buena (2xx) se guarda y un
 * reenvío con la misma clave recibe esa misma respuesta, sin repetir el cambio. Sin la cabecera no hace nada
 * (el agente y quien no trabaja sin red siguen igual). Va después de `requireReviewer`.
 *
 * Solo se recuerdan las respuestas buenas: un rechazo o un conflicto se vuelve a evaluar al reintentar con
 * la misma clave (la persona pudo arreglar lo que faltaba). La clave es de quien la usa y de una sola
 * operación: la misma clave en otra ruta se rechaza.
 */
export const idempotent = createMiddleware<AppEnv>(async (c, next) => {
  const key = c.req.header(IDEMPOTENCY_HEADER);
  if (key === undefined) {
    await next();
    return;
  }
  if (!KEY_PATTERN.test(key)) {
    return errorResponse(c, 'invalid_request', [
      `«${IDEMPOTENCY_HEADER}» no es válida (de 8 a 64 letras, números, «-» o «_»).`,
    ]);
  }
  const reviewerId = c.get('reviewer').id;
  const method = c.req.method;
  const path = new URL(c.req.url).pathname;
  const found = await findStoredResponse(c.env.DB, reviewerId, key);
  if (found) {
    if (found.method !== method || found.path !== path) {
      return errorResponse(c, 'invalid_request', [
        `Esa «${IDEMPOTENCY_HEADER}» ya se usó en otra operación.`,
      ]);
    }
    return new Response(found.body, {
      status: found.status,
      headers: {
        'Content-Type': 'application/json',
        'Idempotent-Replayed': 'true',
      },
    });
  }
  await next();
  if (c.res.status >= 200 && c.res.status < 300) {
    await storeResponse(
      c.env.DB,
      reviewerId,
      key,
      {
        method,
        path,
        status: c.res.status,
        body: await c.res.clone().text(),
      },
      Date.now(),
    );
  }
});
