import { validateDocument } from '@colaboradocs/review-core';
import { describe, expect, it } from 'vitest';
import {
  blankDocument,
  documentFormErrors,
  kindItems,
} from './DocumentForm.utils';

describe('blankDocument', () => {
  it('es un documento que la validación acepta, con una sola sección', () => {
    const result = validateDocument(
      blankDocument('mi-doc', 'Mi documento', '2026-11-18'),
    );
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.value.sections).toHaveLength(1);
  });
});

describe('blankDocument con tipo', () => {
  it('escribe el tipo si no es «other», y nada si lo es', () => {
    expect(blankDocument('a', 'A', '2026-11-25', 'minutes').type).toBe(
      'minutes',
    );
    expect('type' in blankDocument('a', 'A', '2026-11-25', 'other')).toBe(
      false,
    );
    expect('type' in blankDocument('a', 'A', '2026-11-25')).toBe(false);
  });
});

describe('documentFormErrors', () => {
  const ok = { title: 'Plan', id: 'plan', exists: false };

  it('sin título solo pide el título (el id sigue al título y no se reclama aparte)', () => {
    expect(documentFormErrors({ ...ok, title: ' ', id: '' })).toEqual({
      title: 'Escribe el título del documento.',
    });
  });

  it('un id inválido o repetido se señala en el id', () => {
    expect(documentFormErrors({ ...ok, id: 'Mal Id' })).toEqual({
      id: 'Solo minúsculas, números y guiones.',
    });
    expect(documentFormErrors({ ...ok, exists: true })).toEqual({
      id: 'Ya hay un documento con ese id.',
    });
  });

  it('con título e id libre no hay errores', () => {
    expect(documentFormErrors(ok)).toEqual({});
  });
});

describe('kindItems', () => {
  it('ofrece los tipos en singular', () => {
    expect(kindItems().map((item) => item.title)).toEqual([
      'Iniciativa',
      'Acta',
      'Guía',
      'Documento',
    ]);
  });
});
