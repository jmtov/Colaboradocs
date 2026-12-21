import {
  MAX_PENDING_SIGNUPS,
  MAX_SIGNUPS_PER_IP,
  SIGNUP_WINDOW_MS,
  validatePersonInput,
} from '@colaboradocs/review-core';
import { Hono } from 'hono';
import { createDataCipher } from '@/event/data.crypto';
import { eventToday } from '@/event/event.date.utils';
import { ipBucket } from '@/event/ip.utils';
import {
  findInvite,
  findOpenEvent,
  insertSignup,
  purgeSignups,
  recordAttempt,
} from '@/event/signup.queries';
import type { AppEnv } from '@/shared/env.types';
import { errorResponse, readJsonObject } from '@/shared/http.utils';

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Lo único que se usa **sin sesión**. No devuelve nada de nadie: ni asistentes ni si un teléfono ya
 * está guardado (la respuesta a una inscripción es siempre la misma).
 */
export const publicRoute = new Hono<AppEnv>()
  .get('/public/events/:id', async (c) => {
    const event = await findOpenEvent(
      c.env.DB,
      c.req.param('id'),
      eventToday(new Date()),
    );
    return event ? c.json({ name: event.name }) : errorResponse(c, 'not_found');
  })

  .post('/public/events/:id/signups', async (c) => {
    const now = new Date();
    const today = eventToday(now);
    await purgeSignups(c.env.DB, today);
    const event = await findOpenEvent(c.env.DB, c.req.param('id'), today);
    if (!event) return errorResponse(c, 'not_found');
    const { id } = event;
    const body = await readJsonObject(c);
    const checked = validatePersonInput(body?.person);
    if (!checked.ok) return errorResponse(c, 'invalid_request', checked.errors);
    if (body?.consent !== true) {
      return errorResponse(c, 'invalid_request', [
        'Falta la autorización de datos.',
      ]);
    }
    const attempts = await recordAttempt(
      c.env.DB,
      ipBucket(c.req.header('CF-Connecting-IP') ?? 'unknown'),
      now.toISOString(),
      new Date(now.getTime() - SIGNUP_WINDOW_MS).toISOString(),
      new Date(now.getTime() - DAY_MS).toISOString(),
    );
    if (
      attempts > MAX_SIGNUPS_PER_IP ||
      !(await insertSignup(
        c.env.DB,
        await createDataCipher(c.env.DATA_KEY),
        id,
        checked.value,
        now.toISOString(),
        MAX_PENDING_SIGNUPS,
      ))
    ) {
      return errorResponse(c, 'too_many_attempts');
    }
    return c.body(null, 202);
  })

  // Por POST y en el cuerpo: el enlace no queda en los registros de direcciones.
  .post('/public/invite', async (c) => {
    const body = await readJsonObject(c);
    const invite =
      typeof body?.token === 'string'
        ? await findInvite(
            c.env.DB,
            await createDataCipher(c.env.DATA_KEY),
            body.token,
            eventToday(new Date()),
          )
        : null;
    return invite ? c.json(invite) : errorResponse(c, 'not_found');
  });
