import { matchesSearch } from '../shared/search.utils';
import type { AvatarType } from './access.constants';
export type AccessNode = {
  id: string;
  isAdmin: boolean;
  /** Quién la hizo admin; null si la creó el CLI o nunca fue admin. */
  promotedBy: string | null;
};

/**
 * Ids sobre los que `callerId` no puede actuar (quitar acceso, cambiar nivel,
 * regenerar PIN, restablecer dispositivos): ella misma, quien la hizo admin y
 * toda esa cadena hacia arriba, y los admins creados por CLI (la raíz), que
 * solo se gestionan por CLI. Así siempre queda al menos un admin con acceso.
 */
export function lockedReviewerIds(
  people: AccessNode[],
  callerId: string,
): Set<string> {
  const byId = new Map(people.map((person) => [person.id, person]));
  const locked = new Set<string>([callerId]);
  let current = byId.get(callerId)?.promotedBy ?? null;
  while (current !== null && !locked.has(current)) {
    locked.add(current);
    current = byId.get(current)?.promotedBy ?? null;
  }
  for (const person of people) {
    if (person.isAdmin && person.promotedBy === null) locked.add(person.id);
  }
  return locked;
}

/**
 * Qué imagen es de verdad, mirando los primeros bytes (no lo que diga quien la sube): WebP, JPEG o PNG;
 * `null` si es otra cosa.
 */
export function detectAvatarType(bytes: Uint8Array): AvatarType | null {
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

/** Las personas que coinciden con una búsqueda por su nombre o su rol (el municipio), sin distinguir mayúsculas ni acentos. Búsqueda vacía: todas. */
export function searchManagedPeople<
  T extends { name: string; municipality: string | null },
>(people: T[], query: string): T[] {
  return people.filter((person) =>
    matchesSearch(`${person.name} ${person.municipality ?? ''}`, query),
  );
}
