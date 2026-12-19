/**
 * Saneo de lo que el deck deja caer en CSS y en atributos. Todo valor de un deck (tokens, colores,
 * categorías, fuentes, capas, ratios, cuadrícula) pasa por aquí al renderizar, sin importar si el
 * deck se validó: un valor inválido se omite, nunca se lanza.
 */

const MAX_VALUE_LENGTH = 400;

/** Caracteres que sacan a un valor de su declaración o de su bloque, o que parten una línea. */
// biome-ignore lint/suspicious/noControlCharactersInRegex: justamente se buscan los de control
const FORBIDDEN_CHARS = /[<>;{}\\\u0000-\u001f\u007f\u2028\u2029]/;
const FORBIDDEN_WORDS =
  /\/\*|\*\/|@|url\s*\(|image-set\s*\(|image\s*\(|src\s*\(|expression\s*\(|javascript:|<!--|-->/i;

/** Que las comillas y los paréntesis cierren: uno huérfano se tragaría el resto de la línea. */
function isBalanced(value: string): boolean {
  let depth = 0;
  let quote: string | undefined;
  for (const char of value) {
    if (quote) {
      if (char === quote) quote = undefined;
    } else if (char === '"' || char === "'") quote = char;
    else if (char === '(') depth++;
    else if (char === ')' && --depth < 0) return false;
  }
  return !quote && depth === 0;
}

/**
 * El valor de una declaración CSS (`clamp(…)`, `#fff`, `color-mix(…)`, `"Geist", sans-serif`), o
 * `undefined` si no es seguro: texto sin `; { } < > \`, sin comentarios, sin `@`, sin `url(`, con
 * comillas y paréntesis cerrados.
 */
export function safeCssValue(value: unknown): string | undefined {
  if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  if (typeof value !== 'string') return undefined;
  const text = value.trim();
  if (!text || text.length > MAX_VALUE_LENGTH) return undefined;
  if (FORBIDDEN_CHARS.test(text) || FORBIDDEN_WORDS.test(text))
    return undefined;
  return isBalanced(text) ? text : undefined;
}

/** Un nombre de clase, de variable o de atributo: solo `[A-Za-z0-9_-]`; si no, `undefined`. */
export function safeIdent(value: unknown): string | undefined {
  return typeof value === 'string' && /^[A-Za-z0-9_-]+$/.test(value)
    ? value
    : undefined;
}

/** Un número finito; si el valor no lo es, el de respaldo. */
export function safeNumber(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

/** Un entero entre `min` y `max`; si el valor no es un número finito, el de respaldo. */
export function safeInt(
  value: unknown,
  fallback: number,
  min = Number.MIN_SAFE_INTEGER,
  max = Number.MAX_SAFE_INTEGER,
): number {
  return Math.min(max, Math.max(min, Math.trunc(safeNumber(value, fallback))));
}

/** El nombre de una familia tipográfica: letras, números, espacios, `_`, `-` y `.`. */
export function safeFontFamily(value: unknown): string | undefined {
  return typeof value === 'string' &&
    value.length <= 80 &&
    /^[\p{L}\p{N}][\p{L}\p{N} _.-]*$/u.test(value)
    ? value
    : undefined;
}

/** Un peso de fuente: `600` o un rango (`'200 800'`). */
export function safeFontWeight(value: unknown): string | undefined {
  const text = typeof value === 'number' ? String(value) : value;
  return typeof text === 'string' && /^\d{1,4}( \d{1,4})?$/.test(text)
    ? text
    : undefined;
}

/** El nombre de un archivo (sin carpetas ni `..`). */
export function safeFileName(value: unknown): string | undefined {
  return typeof value === 'string' &&
    value.length <= 120 &&
    /^[A-Za-z0-9][A-Za-z0-9_.-]*$/.test(value) &&
    !value.includes('..')
    ? value
    : undefined;
}

/** Una ruta relativa de carpetas (`assets/fonts`): segmentos seguros separados por `/`, sin `..`. */
export function safeRelativePath(value: unknown): string | undefined {
  return typeof value === 'string' &&
    value.length <= 200 &&
    /^[A-Za-z0-9_.-]+(\/[A-Za-z0-9_.-]+)*$/.test(value) &&
    !value.split('/').some((part) => part === '..' || part === '.')
    ? value
    : undefined;
}

const DATA_IMAGE =
  /^data:image\/(?:png|jpeg|gif|webp|avif);base64,[A-Za-z0-9+/]+={0,2}$/;
const MAX_DATA_IMAGE_LENGTH = 3_000_000;

/**
 * La dirección de una imagen del deck (bloques `image` y `qr`, capas de fondo), o `undefined`.
 * Solo dos orígenes: un archivo del propio deck (ruta relativa, `assets/qr.svg`) o una imagen
 * incrustada `data:image/{png,jpeg,gif,webp,avif};base64,…` (hasta ~3 MB de texto). Nada de
 * `http(s):`, `//host`, `blob:`, `javascript:` ni `data:` de otro tipo (tampoco `svg+xml`): un deck
 * no hace que el navegador de quien lo ve pida nada a un servidor ajeno ni abra un vector de script.
 * Lo que pasa nunca trae espacios, paréntesis ni comillas, así que cabe sin comillas en `url(…)`.
 */
export function safeAssetSrc(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  if (value.startsWith('data:'))
    return value.length <= MAX_DATA_IMAGE_LENGTH && DATA_IMAGE.test(value)
      ? value
      : undefined;
  return safeRelativePath(value);
}
