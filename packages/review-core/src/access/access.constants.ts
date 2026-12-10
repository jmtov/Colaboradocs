/** Largo máximo del nombre y del rol de una persona. */
export const MAX_NAME_LENGTH = 80;
export const MAX_ROLE_LENGTH = 80;

/** Alfabeto de los PIN: sin 0/O/1/I/L para que no se confundan al copiarlos. */
export const PIN_ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';

/** Largo del PIN sin el guion (se muestra como XXXX-XXXX). */
export const PIN_LENGTH = 8;

/** Peso máximo de una imagen de perfil, en bytes (el navegador la reduce antes de subirla). */
export const MAX_AVATAR_BYTES = 150_000;

/** Tipos de imagen de perfil que se aceptan. */
export const AVATAR_TYPES = ['image/webp', 'image/jpeg', 'image/png'] as const;
export type AvatarType = (typeof AVATAR_TYPES)[number];

/** Dispositivos que puede usar un mismo PIN antes de que haya que resetearlo. */
export const DEFAULT_MAX_DEVICES = 3;
