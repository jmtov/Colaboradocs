import { isPinKind, MAX_PINS, type Pin } from '@colaboradocs/review-core';
import { Hono } from 'hono';
import { requireReviewer } from '@/access/auth.middleware';
import type { AppEnv } from '@/shared/env.types';
import { errorResponse } from '@/shared/http.utils';
import {
  countPins,
  deletePin,
  insertPin,
  isPinned,
  listPins,
  pinTargetExists,
} from '@/shared/pin.queries';

/** Lo fijado que pide la URL (`/pins/document/acta`), o null si el tipo no existe. */
function pinOf(kind: string, id: string): Pin | null {
  return isPinKind(kind) ? { kind, id } : null;
}

/** «Fijados» de cada persona: solo ve y cambia los suyos. */
export const pinsRoute = new Hono<AppEnv>()
  .get('/pins', requireReviewer, async (c) =>
    c.json(await listPins(c.env.DB, c.get('reviewer').id)),
  )

  // Fijar es idempotente: volver a fijar lo mismo no hace nada (ni cuenta contra el tope).
  .put('/pins/:kind/:id', requireReviewer, async (c) => {
    const pin = pinOf(c.req.param('kind'), c.req.param('id'));
    if (!pin) return errorResponse(c, 'invalid_request', ['Tipo desconocido.']);
    const reviewerId = c.get('reviewer').id;
    if (!(await pinTargetExists(c.env.DB, pin))) {
      return errorResponse(c, 'not_found');
    }
    if (
      !(await isPinned(c.env.DB, reviewerId, pin)) &&
      (await countPins(c.env.DB, reviewerId)) >= MAX_PINS
    ) {
      return errorResponse(c, 'invalid_request', [
        `Puedes fijar hasta ${MAX_PINS} cosas.`,
      ]);
    }
    await insertPin(c.env.DB, reviewerId, pin, new Date().toISOString());
    return c.json(await listPins(c.env.DB, reviewerId));
  })

  .delete('/pins/:kind/:id', requireReviewer, async (c) => {
    const pin = pinOf(c.req.param('kind'), c.req.param('id'));
    if (!pin) return errorResponse(c, 'invalid_request', ['Tipo desconocido.']);
    const reviewerId = c.get('reviewer').id;
    await deletePin(c.env.DB, reviewerId, pin);
    return c.json(await listPins(c.env.DB, reviewerId));
  });
