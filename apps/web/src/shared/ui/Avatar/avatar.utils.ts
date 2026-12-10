import { AVATAR_TYPES, MAX_AVATAR_BYTES } from '@colaboradocs/review-core';

/** Lado de la imagen de perfil que se sube, en px: sobra para verla grande en el perfil. */
export const AVATAR_SIZE = 256;

/** El cuadrado centrado más grande que cabe en una imagen de `width` × `height`. */
export function squareCrop(
  width: number,
  height: number,
): { x: number; y: number; side: number } {
  const side = Math.min(width, height);
  return {
    x: Math.round((width - side) / 2),
    y: Math.round((height - side) / 2),
    side,
  };
}

/** Las iniciales para mostrar sin imagen: la primera letra de las dos primeras palabras. */
export function initialsOf(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  return words
    .slice(0, 2)
    .map((word) => word.charAt(0).toLocaleUpperCase('es'))
    .join('');
}

/**
 * Recorta al centro en un cuadrado y reduce a `AVATAR_SIZE`, en WebP (o JPEG si el navegador no sabe
 * WebP). Devuelve `null` si no es una imagen que el navegador pueda abrir o no cabe en el peso máximo.
 */
export async function resizeToAvatar(file: Blob): Promise<Blob | null> {
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    return null;
  }
  const canvas = document.createElement('canvas');
  canvas.width = AVATAR_SIZE;
  canvas.height = AVATAR_SIZE;
  const context = canvas.getContext('2d');
  if (!context) return null;
  const { x, y, side } = squareCrop(bitmap.width, bitmap.height);
  context.drawImage(bitmap, x, y, side, side, 0, 0, AVATAR_SIZE, AVATAR_SIZE);
  bitmap.close();
  for (const [type, quality] of [
    ['image/webp', 0.85],
    ['image/jpeg', 0.85],
    ['image/jpeg', 0.6],
  ] as const) {
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, type, quality),
    );
    // El navegador devuelve PNG si no sabe el formato pedido: solo vale lo que se pidió y cabe.
    if (
      blob &&
      blob.type === type &&
      (AVATAR_TYPES as readonly string[]).includes(blob.type) &&
      blob.size <= MAX_AVATAR_BYTES
    ) {
      return blob;
    }
  }
  return null;
}
