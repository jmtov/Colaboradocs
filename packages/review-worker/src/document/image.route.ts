import {
  detectImageType,
  isDocumentImageSrc,
  MAX_IMAGE_BYTES,
  maxBytesFor,
} from '@colaboradocs/review-core';
import { type Context, Hono } from 'hono';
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
export const createImageRoute = (storageFor: ImageStorageFor = d1Storage) => {
  /** Valida por sus bytes (no por lo que diga quien la sube), la guarda y responde con su dirección. */
  async function store(c: Context<AppEnv>, data: ArrayBuffer) {
    if (data.byteLength === 0) return errorResponse(c, 'invalid_request');
    if (data.byteLength > MAX_IMAGE_BYTES) return errorResponse(c, 'too_large');
    const contentType = detectImageType(new Uint8Array(data));
    if (!contentType) return errorResponse(c, 'invalid_request');
    if (data.byteLength > maxBytesFor(contentType))
      return errorResponse(c, 'too_large');
    const id = crypto.randomUUID();
    await storageFor(c.env).save({
      id,
      contentType,
      data,
      uploadedBy: c.get('reviewer').id,
      now: new Date().toISOString(),
    });
    return c.json({ id, src: `/api/images/${id}` }, 201);
  }

  return (
    new Hono<AppEnv>()
      // El navegador ya la redujo: el cuerpo son los bytes de la imagen.
      .post('/admin/images', async (c) => {
        const declared = Number(c.req.header('Content-Length') ?? 0);
        if (declared > MAX_IMAGE_BYTES) return errorResponse(c, 'too_large');
        return store(c, await c.req.arrayBuffer());
      })

      // Lo mismo para quien no maneja bytes (el agente, por UTCP): un SVG como texto (`text`) o
      // cualquier imagen en base64 (`base64`); lleva exactamente uno. Pasa por las mismas comprobaciones.
      .post('/admin/images/upload', async (c) => {
        const body = await c.req.json().catch(() => null);
        const { text, base64 } = (body ?? {}) as {
          text?: unknown;
          base64?: unknown;
        };
        if ((typeof text === 'string') === (typeof base64 === 'string'))
          return errorResponse(c, 'invalid_request');
        if (typeof text === 'string') {
          return store(c, new TextEncoder().encode(text).buffer as ArrayBuffer);
        }
        const raw = String(base64).replace(/\s+/g, '');
        // Un tope antes de decodificar: base64 pesa ~4/3 de los bytes.
        if (raw.length > Math.ceil((MAX_IMAGE_BYTES * 4) / 3) + 4)
          return errorResponse(c, 'too_large');
        let bytes: Uint8Array;
        try {
          bytes = Uint8Array.from(atob(raw), (char) => char.charCodeAt(0));
        } catch {
          return errorResponse(c, 'invalid_request');
        }
        return store(c, bytes.buffer as ArrayBuffer);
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
          // Un SVG abierto directo en el navegador no puede ejecutar nada ni cargar recursos (dentro de un `<img>` ya no corre código).
          'Content-Security-Policy':
            "sandbox; default-src 'none'; style-src 'unsafe-inline'",
        });
      })
  );
};

export const imageRoute = createImageRoute();
