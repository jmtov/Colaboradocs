import {
  detectImageType,
  isDocumentImageSrc,
  MAX_IMAGE_BYTES,
} from '@colaboradocs/review-core';
import { Hono } from 'hono';
import { requireReviewer } from '@/access/auth.middleware';
import type { AppEnv } from '@/shared/env.types';
import { errorResponse } from '@/shared/http.utils';
import { createD1ImageStorage, type ImageStorage } from './image.storage';

/** Con qué guarda y lee la ruta; por defecto, D1. */
export type ImageStorageFor = (env: AppEnv['Bindings']) => ImageStorage;
const d1Storage: ImageStorageFor = (env) => createD1ImageStorage(env.DB);

/**
 * Las imágenes adjuntas de los documentos. Subir es de admins (`/admin/*` niega por omisión);
 * verlas, de cualquiera con sesión (el HTML del documento las pide por su `src`).
 */
export const createImageRoute = (storageFor: ImageStorageFor = d1Storage) =>
  new Hono<AppEnv>()
    // El navegador ya la redujo; aquí se comprueba por sus bytes que sea una imagen de verdad y que no pese de más.
    .post('/admin/images', async (c) => {
      const declared = Number(c.req.header('Content-Length') ?? 0);
      if (declared > MAX_IMAGE_BYTES) return errorResponse(c, 'too_large');
      const data = await c.req.arrayBuffer();
      if (data.byteLength === 0) return errorResponse(c, 'invalid_request');
      if (data.byteLength > MAX_IMAGE_BYTES)
        return errorResponse(c, 'too_large');
      const contentType = detectImageType(new Uint8Array(data));
      if (!contentType) return errorResponse(c, 'invalid_request');
      const id = crypto.randomUUID();
      await storageFor(c.env).save({
        id,
        contentType,
        data,
        uploadedBy: c.get('reviewer').id,
        now: new Date().toISOString(),
      });
      return c.json({ id, src: `/api/images/${id}` }, 201);
    })

    .get('/images/:id', requireReviewer, async (c) => {
      const id = c.req.param('id');
      if (!isDocumentImageSrc(`/api/images/${id}`))
        return errorResponse(c, 'not_found');
      const image = await storageFor(c.env).find(id);
      if (!image) return errorResponse(c, 'not_found');
      return c.body(image.data, 200, {
        'Content-Type': image.contentType,
        'Cache-Control': 'private, max-age=31536000, immutable',
        'X-Content-Type-Options': 'nosniff',
      });
    });

export const imageRoute = createImageRoute();
