/**
 * Dónde viven los bytes de las imágenes de los documentos. La ruta (`image.route.ts`) solo conoce
 * esta interfaz: cambiar de lugar (D1 hoy; R2 si el volumen lo pide) es escribir otra
 * implementación, sin tocar la ruta, el limpiador ni la página. La de memoria sirve para
 * probar sin base de datos.
 */
export type StoredImage = {
  contentType: string;
  data: Uint8Array<ArrayBuffer>;
};

export type NewImage = {
  id: string;
  contentType: string;
  data: ArrayBuffer;
  uploadedBy: string;
  now: string;
};

export interface ImageStorage {
  save(image: NewImage): Promise<void>;
  find(id: string): Promise<StoredImage | null>;
}

/** En la tabla `document_images` de D1. */
export function createD1ImageStorage(db: D1Database): ImageStorage {
  return {
    async save(image) {
      await db
        .prepare(
          'INSERT INTO document_images (id, content_type, data, uploaded_by, created_at) VALUES (?, ?, ?, ?, ?)',
        )
        .bind(
          image.id,
          image.contentType,
          image.data,
          image.uploadedBy,
          image.now,
        )
        .run();
    },
    async find(id) {
      const row = await db
        .prepare('SELECT content_type, data FROM document_images WHERE id = ?')
        .bind(id)
        .first<{ content_type: string; data: number[] | ArrayBuffer }>();
      // D1 entrega un BLOB como lista de números; el entorno de pruebas, a veces como ArrayBuffer.
      return row
        ? { contentType: row.content_type, data: new Uint8Array(row.data) }
        : null;
    },
  };
}

/** En memoria: para probar la ruta o el flujo sin base de datos. Se pierde al reiniciar. */
export function createMemoryImageStorage(): ImageStorage {
  const images = new Map<string, StoredImage>();
  return {
    async save(image) {
      images.set(image.id, {
        contentType: image.contentType,
        data: new Uint8Array(image.data.slice(0)),
      });
    },
    async find(id) {
      return images.get(id) ?? null;
    },
  };
}
