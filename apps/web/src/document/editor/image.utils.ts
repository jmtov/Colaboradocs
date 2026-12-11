import { MAX_IMAGE_BYTES, MAX_SVG_BYTES } from '@colaboradocs/review-core';

/** El lado mayor de una imagen del documento, en px: se ve nítida en pantallas grandes y pesa poco. */
export const MAX_IMAGE_SIDE = 1600;

/** Las medidas de una imagen de `width` × `height` reducida para que su lado mayor no pase de `max` (nunca la agranda). */
export function fitSize(
  width: number,
  height: number,
  max: number = MAX_IMAGE_SIDE,
): { width: number; height: number } {
  const scale = Math.min(1, max / Math.max(width, height));
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}

/**
 * Reduce una imagen a `MAX_IMAGE_SIDE` y la comprime (WebP, o JPEG si el navegador no sabe WebP; baja la
 * calidad hasta que cabe). Devuelve `null` si no es una imagen que el navegador pueda abrir o no cabe.
 */
export async function resizeForDocument(file: Blob): Promise<Blob | null> {
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    return null;
  }
  const { width, height } = fitSize(bitmap.width, bitmap.height);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  if (!context) return null;
  // Un PNG con transparencia saldría negro en JPEG: se pinta sobre blanco.
  context.fillStyle = '#fff';
  context.fillRect(0, 0, width, height);
  context.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();
  for (const [type, quality] of [
    ['image/webp', 0.85],
    ['image/webp', 0.7],
    ['image/jpeg', 0.8],
    ['image/jpeg', 0.6],
  ] as const) {
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, type, quality),
    );
    // El navegador devuelve PNG si no sabe el formato pedido: solo vale lo que se pidió y cabe.
    if (blob && blob.type === type && blob.size <= MAX_IMAGE_BYTES) return blob;
  }
  return null;
}

export const isSvg = (file: Blob): boolean =>
  file.type === 'image/svg+xml' ||
  ('name' in file && /\.svg$/i.test(String(file.name)));

/** Un SVG listo para subir (sin tocarlo), o `null` si pasa del tope. El Worker comprueba que sea seguro. */
export async function readSvg(file: Blob): Promise<Blob | null> {
  if (file.size === 0 || file.size > MAX_SVG_BYTES) return null;
  return new Blob([await file.arrayBuffer()], { type: 'image/svg+xml' });
}
