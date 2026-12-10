/** Cuánto puede pesar una imagen de un documento (ya reducida por el navegador). D1 admite 2 MB por fila. */
export const MAX_IMAGE_BYTES = 1_000_000;

/** Largo máximo del texto alternativo de una imagen. */
export const MAX_IMAGE_ALT_LENGTH = 300;

/** Las imágenes de un documento se guardan aparte y el HTML solo guarda su dirección: `/api/images/<id>`. */
const IMAGE_SRC_PATTERN = /^\/api\/images\/[a-z0-9-]{8,64}$/;

/** Si `src` es la dirección de una imagen adjunta (nunca una URL externa ni `data:`). */
export function isDocumentImageSrc(src: string): boolean {
  return IMAGE_SRC_PATTERN.test(src);
}

/** El id de una imagen a partir de su dirección, o null si no es una. */
export function imageIdFromSrc(src: string): string | null {
  return isDocumentImageSrc(src) ? (src.split('/').pop() ?? null) : null;
}

export const IMAGE_TYPES = ['image/webp', 'image/jpeg', 'image/png'] as const;
export type ImageType = (typeof IMAGE_TYPES)[number];

/** Qué imagen es de verdad, por sus primeros bytes (no por lo que diga quien la sube); null si es otra cosa. */
export function detectImageType(bytes: Uint8Array): ImageType | null {
  const at = (index: number) => bytes[index];
  if (at(0) === 0xff && at(1) === 0xd8 && at(2) === 0xff) return 'image/jpeg';
  if (
    at(0) === 0x89 &&
    at(1) === 0x50 &&
    at(2) === 0x4e &&
    at(3) === 0x47 &&
    at(4) === 0x0d &&
    at(5) === 0x0a &&
    at(6) === 0x1a &&
    at(7) === 0x0a
  ) {
    return 'image/png';
  }
  const text = (from: number, to: number) =>
    String.fromCharCode(...bytes.slice(from, to));
  if (bytes.length >= 12 && text(0, 4) === 'RIFF' && text(8, 12) === 'WEBP') {
    return 'image/webp';
  }
  return null;
}
