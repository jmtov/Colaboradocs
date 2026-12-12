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

/** Las direcciones de imagen que aparecen en `value` (el JSON de un documento), sin repetir y en orden de aparición. */
export function documentImageSrcs(value: unknown): string[] {
  const found = JSON.stringify(value).matchAll(
    /\/api\/images\/[a-z0-9-]{8,64}(?![a-z0-9-])/g,
  );
  return [...new Set([...found].map((match) => match[0]))];
}

/** Cuánto puede pesar un SVG: es texto y se sube tal cual (sin reducirlo), así que el tope es menor. */
export const MAX_SVG_BYTES = 200_000;

export const IMAGE_TYPES = [
  'image/webp',
  'image/jpeg',
  'image/png',
  'image/svg+xml',
] as const;
export type ImageType = (typeof IMAGE_TYPES)[number];

/** Cuánto puede pesar una imagen de ese tipo. */
export function maxBytesFor(type: ImageType): number {
  return type === 'image/svg+xml' ? MAX_SVG_BYTES : MAX_IMAGE_BYTES;
}

/** Lo que un SVG adjunto no puede traer: código, referencias a otros recursos o cualquier cosa que no sea dibujo. */
const FORBIDDEN_SVG: RegExp[] = [
  /<\s*script/i,
  /<\s*foreignObject/i,
  /<\s*(iframe|embed|object|audio|video|canvas|link|meta|base)\b/i,
  /\son[a-z]+\s*=/i,
  /javascript\s*:/i,
  /data\s*:/i,
  /<!ENTITY/i,
  /<!DOCTYPE[^>]*\[/i,
  /@import/i,
  // Una referencia (`href`, `url(...)`) solo puede ser a algo del propio dibujo (`#id`).
  /\b(?:xlink:)?href\s*=\s*(?:"\s*(?!#)|'\s*(?!#)|(?!["'\s#]))/i,
  /url\(\s*(?:"\s*(?!#)|'\s*(?!#)|(?!["'\s#]))/i,
  /attributeName\s*=\s*["']?\s*(?:xlink:)?href/i,
];

/**
 * Si `bytes` es un SVG que se puede servir como imagen: empieza como un SVG (tras una declaración
 * XML, comentarios o un DOCTYPE simple) y no trae nada de `FORBIDDEN_SVG`. Dentro de un `<img>` el
 * navegador no ejecuta nada de un SVG; esto es defensa en profundidad por si alguien abre su
 * dirección directa.
 */
export function isSafeSvg(bytes: Uint8Array): boolean {
  if (bytes.length === 0 || bytes.length > MAX_SVG_BYTES) return false;
  let text: string;
  try {
    text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return false;
  }
  const body = text.replace(/^\uFEFF/, '').trimStart();
  const prologue =
    /^(?:<\?xml[^>]*\?>\s*|<!--[\s\S]*?-->\s*|<!DOCTYPE[^>[]*>\s*)*<svg[\s>]/i;
  if (!prologue.test(body) || !/<\/svg\s*>\s*$/i.test(body)) return false;
  return !FORBIDDEN_SVG.some((pattern) => pattern.test(body));
}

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
  if (isSafeSvg(bytes)) return 'image/svg+xml';
  return null;
}
