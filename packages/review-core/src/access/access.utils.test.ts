import { describe, expect, it } from 'vitest';
import {
  type AccessNode,
  detectAvatarType,
  lockedReviewerIds,
  searchManagedPeople,
} from './access.utils';

const root: AccessNode = { id: 'root', isAdmin: true, promotedBy: null };
const b: AccessNode = { id: 'b', isAdmin: true, promotedBy: 'root' };
const c: AccessNode = { id: 'c', isAdmin: true, promotedBy: 'b' };
const d: AccessNode = { id: 'd', isAdmin: true, promotedBy: 'root' };
const member: AccessNode = { id: 'm', isAdmin: false, promotedBy: null };

describe('lockedReviewerIds', () => {
  it('bloquea a la persona misma y a toda su cadena de ancestros', () => {
    const locked = lockedReviewerIds([root, b, c, d, member], 'c');
    expect([...locked].sort()).toEqual(['b', 'c', 'root']);
  });

  it('no deja que un descendiente toque a la raíz aunque no la haya hecho directamente', () => {
    expect(lockedReviewerIds([root, b, c], 'c').has('root')).toBe(true);
  });

  it('un admin no toca a sus pares ni a sus descendientes: sí, a quien no es de su cadena', () => {
    const locked = lockedReviewerIds([root, b, c, d], 'b');
    expect(locked.has('d')).toBe(false);
    expect(locked.has('c')).toBe(false);
  });

  it('los admins creados por CLI quedan bloqueados para todos', () => {
    const other: AccessNode = { id: 'r2', isAdmin: true, promotedBy: null };
    expect(lockedReviewerIds([root, other, b], 'b').has('r2')).toBe(true);
  });

  it('quien no es admin no bloquea a miembros comunes', () => {
    expect(lockedReviewerIds([root, member], 'root').has('m')).toBe(false);
  });

  it('tolera ciclos en promotedBy', () => {
    const x: AccessNode = { id: 'x', isAdmin: true, promotedBy: 'y' };
    const y: AccessNode = { id: 'y', isAdmin: true, promotedBy: 'x' };
    expect([...lockedReviewerIds([x, y], 'x')].sort()).toEqual(['x', 'y']);
  });
});

describe('detectAvatarType', () => {
  const ascii = (text: string) => [...text].map((char) => char.charCodeAt(0));

  it('reconoce JPEG, PNG y WebP por sus primeros bytes', () => {
    expect(detectAvatarType(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]))).toBe(
      'image/jpeg',
    );
    expect(
      detectAvatarType(
        new Uint8Array([0x89, ...ascii('PNG'), 0x0d, 0x0a, 0x1a, 0x0a, 0]),
      ),
    ).toBe('image/png');
    expect(
      detectAvatarType(
        new Uint8Array([...ascii('RIFF'), 1, 2, 3, 4, ...ascii('WEBP')]),
      ),
    ).toBe('image/webp');
  });

  it('rechaza lo demás: SVG, HTML, GIF, vacío o un RIFF que no es WebP', () => {
    for (const text of ['<svg xmlns="x"></svg>', '<html>', 'GIF89a']) {
      expect(detectAvatarType(new Uint8Array(ascii(text)))).toBeNull();
    }
    expect(detectAvatarType(new Uint8Array())).toBeNull();
    expect(
      detectAvatarType(
        new Uint8Array([...ascii('RIFF'), 1, 2, 3, 4, ...ascii('WAVE')]),
      ),
    ).toBeNull();
  });
});

describe('searchManagedPeople', () => {
  const people = [
    { name: 'María Gómez', municipality: 'Un municipio' },
    { name: 'Luis Pérez', municipality: null },
    { name: 'Ana Ruiz', municipality: 'Otro lugar' },
  ];
  const names = (query: string) =>
    searchManagedPeople(people, query).map((person) => person.name);

  it('busca en el nombre y en el rol, sin acentos ni mayúsculas', () => {
    expect(names('maria')).toEqual(['María Gómez']);
    expect(names('OTRO')).toEqual(['Ana Ruiz']);
    expect(names('perez')).toEqual(['Luis Pérez']);
    expect(names('zzz')).toEqual([]);
  });

  it('sin búsqueda, todas; con varias palabras, deben estar todas', () => {
    expect(names('')).toHaveLength(3);
    expect(names('luis perez')).toEqual(['Luis Pérez']);
    expect(names('luis gomez')).toEqual([]);
  });
});
