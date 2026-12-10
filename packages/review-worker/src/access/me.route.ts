import {
  detectAvatarType,
  MAX_AVATAR_BYTES,
  type MyDevices,
} from '@colaboradocs/review-core';
import { Hono } from 'hono';
import { requireReviewer } from '@/access/auth.middleware';
import {
  findAvatar,
  listDevices,
  removeAvatar,
  removeDevice,
  saveAvatar,
} from '@/access/reviewers.queries';
import type { AppEnv } from '@/shared/env.types';
import { errorResponse } from '@/shared/http.utils';

/**
 * Lo propio de cada persona (perfil): su imagen y sus dispositivos con sesión. Pasa por `requireReviewer`, así que
 * solo ve y toca los suyos. Quitar uno cierra su sesión al instante; si es el de ahora, la persona
 * tendrá que volver a entrar con su PIN.
 */
export const meRoute = new Hono<AppEnv>()
  .get('/me/devices', requireReviewer, async (c) => {
    const { devices, max } = await listDevices(c.env.DB, c.get('reviewer').id);
    const current = c.get('deviceId');
    return c.json({
      devices: devices.map((device) => ({
        ...device,
        current: device.id === current,
      })),
      max,
    } satisfies MyDevices);
  })

  .delete('/me/devices/:id', requireReviewer, async (c) => {
    const removed = await removeDevice(
      c.env.DB,
      c.get('reviewer').id,
      c.req.param('id'),
    );
    return removed ? c.body(null, 204) : errorResponse(c, 'not_found');
  })
  .get('/me/avatar', requireReviewer, async (c) => {
    const avatar = await findAvatar(c.env.DB, c.get('reviewer').id);
    if (!avatar) return errorResponse(c, 'not_found');
    return c.body(avatar.data, 200, {
      'Content-Type': avatar.contentType,
      'Cache-Control': 'private, no-cache',
      'X-Content-Type-Options': 'nosniff',
    });
  })

  // La imagen de otra persona (para las tareas y las fichas): la ve cualquiera con sesión.
  .get('/people/:id/avatar', requireReviewer, async (c) => {
    const avatar = await findAvatar(c.env.DB, c.req.param('id'));
    if (!avatar) return errorResponse(c, 'not_found');
    return c.body(avatar.data, 200, {
      'Content-Type': avatar.contentType,
      'Cache-Control': 'private, no-cache',
      'X-Content-Type-Options': 'nosniff',
    });
  })

  // La imagen ya viene reducida por el navegador; aquí se comprueba que sea una imagen de verdad (por
  // sus bytes, no por lo que diga el encabezado) y que no pese de más.
  .put('/me/avatar', requireReviewer, async (c) => {
    const declared = Number(c.req.header('Content-Length') ?? 0);
    if (declared > MAX_AVATAR_BYTES) return errorResponse(c, 'too_large');
    const data = await c.req.arrayBuffer();
    if (data.byteLength === 0) return errorResponse(c, 'invalid_request');
    if (data.byteLength > MAX_AVATAR_BYTES)
      return errorResponse(c, 'too_large');
    const type = detectAvatarType(new Uint8Array(data));
    if (!type) return errorResponse(c, 'invalid_request');
    await saveAvatar(
      c.env.DB,
      c.get('reviewer').id,
      type,
      data,
      new Date().toISOString(),
    );
    return c.body(null, 204);
  })

  .delete('/me/avatar', requireReviewer, async (c) => {
    await removeAvatar(c.env.DB, c.get('reviewer').id);
    return c.body(null, 204);
  });
