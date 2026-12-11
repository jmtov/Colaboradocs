import { describe, expect, it } from 'vitest';
import {
  groupLabels,
  labelIdsFrom,
  matchesLabelQuery,
  sameLabelName,
  validateLabelGroupInput,
  validateLabelIdsInput,
  validateLabelInput,
} from './label.utils';

describe('validateLabelInput', () => {
  it('limpia el nombre y junta los espacios', () => {
    expect(validateLabelInput({ name: '  Línea   uno ' })).toEqual({
      ok: true,
      value: { name: 'Línea uno' },
    });
  });

  it('rechaza nombre vacío, largo o que no sea texto', () => {
    expect(validateLabelInput({ name: '   ' }).ok).toBe(false);
    expect(validateLabelInput({ name: 'x'.repeat(41) }).ok).toBe(false);
    expect(validateLabelInput({ name: 3 }).ok).toBe(false);
    expect(validateLabelInput(null).ok).toBe(false);
  });
});

describe('sameLabelName', () => {
  it('no distingue mayúsculas ni acentos', () => {
    expect(sameLabelName('Educación', 'EDUCACION')).toBe(true);
    expect(sameLabelName('Educación', 'Salud')).toBe(false);
  });
});

describe('labelIdsFrom', () => {
  it('acepta una lista de ids y quita los repetidos', () => {
    const errors: string[] = [];
    expect(labelIdsFrom(['a', 'b', 'a'], errors)).toEqual(['a', 'b']);
    expect(errors).toEqual([]);
  });

  it('acepta la lista vacía (quitar todas)', () => {
    expect(labelIdsFrom([], [])).toEqual([]);
  });

  it('rechaza lo que no es lista, un id con mala forma y pasarse del máximo', () => {
    for (const bad of [
      'a',
      null,
      [3],
      ['Con Espacios'],
      Array.from({ length: 11 }, (_, i) => `l${i}`),
    ]) {
      const errors: string[] = [];
      expect(labelIdsFrom(bad, errors)).toBeUndefined();
      expect(errors).not.toEqual([]);
    }
  });
});

describe('validateLabelIdsInput', () => {
  it('pide un objeto con labelIds', () => {
    expect(validateLabelIdsInput({ labelIds: ['a'] })).toEqual({
      ok: true,
      value: { labelIds: ['a'] },
    });
    expect(validateLabelIdsInput({}).ok).toBe(false);
    expect(validateLabelIdsInput([]).ok).toBe(false);
  });
});

describe('validateLabelInput: grupo', () => {
  it('acepta el grupo, null (sin grupo) o nada', () => {
    expect(validateLabelInput({ name: 'Salud', groupId: 'g1' })).toEqual({
      ok: true,
      value: { name: 'Salud', groupId: 'g1' },
    });
    expect(validateLabelInput({ name: 'Salud', groupId: null })).toEqual({
      ok: true,
      value: { name: 'Salud', groupId: null },
    });
    expect(validateLabelInput({ name: 'Salud' })).toEqual({
      ok: true,
      value: { name: 'Salud' },
    });
  });

  it('rechaza un grupo que no es un id', () => {
    expect(validateLabelInput({ name: 'Salud', groupId: 7 }).ok).toBe(false);
    expect(validateLabelInput({ name: 'Salud', groupId: 'A B' }).ok).toBe(
      false,
    );
  });

  it('al cambiar, el nombre es opcional pero algo tiene que cambiar', () => {
    expect(validateLabelInput({ groupId: 'g1' }, false)).toEqual({
      ok: true,
      value: { groupId: 'g1' },
    });
    expect(validateLabelInput({}, false).ok).toBe(false);
    expect(validateLabelInput({ groupId: 'g1' }).ok).toBe(false);
  });
});

describe('validateLabelGroupInput', () => {
  it('limpia el nombre y rechaza vacío o largo', () => {
    expect(validateLabelGroupInput({ name: '  Áreas  de  trabajo ' })).toEqual({
      ok: true,
      value: { name: 'Áreas de trabajo' },
    });
    expect(validateLabelGroupInput({ name: ' ' }).ok).toBe(false);
    expect(validateLabelGroupInput({ name: 'x'.repeat(41) }).ok).toBe(false);
    expect(validateLabelGroupInput([]).ok).toBe(false);
  });
});

describe('matchesLabelQuery', () => {
  it('sin distinguir mayúsculas ni acentos, y con todas las palabras', () => {
    expect(matchesLabelQuery('Tecnología y comunicaciones', 'TECNOLOGIA')).toBe(
      true,
    );
    expect(
      matchesLabelQuery('Tecnología y comunicaciones', 'comun tecno'),
    ).toBe(true);
    expect(matchesLabelQuery('Tecnología y comunicaciones', 'salud')).toBe(
      false,
    );
    expect(matchesLabelQuery('Salud', '   ')).toBe(true);
  });
});

describe('groupLabels', () => {
  const groups = [
    { id: 'g1', name: 'Áreas' },
    { id: 'g2', name: 'Vacío' },
    { id: 'g3', name: 'Proyectos' },
  ];
  const labels = [
    { id: 'a', name: 'A', groupId: 'g3' },
    { id: 'b', name: 'B', groupId: null },
    { id: 'c', name: 'C', groupId: 'g1' },
    { id: 'd', name: 'D', groupId: 'g1' },
    { id: 'e', name: 'E', groupId: 'borrado' },
  ].map((label) => ({
    ...label,
    description: null,
    icon: null,
    color: null,
  }));

  it('un grupo con sus etiquetas, en el orden de los grupos; sin las vacías', () => {
    const sections = groupLabels(labels, groups);
    expect(sections.map((section) => section.group?.id ?? null)).toEqual([
      'g1',
      'g3',
      null,
    ]);
    expect(sections[0]?.labels.map((label) => label.id)).toEqual(['c', 'd']);
  });

  it('las que no tienen grupo, o cuyo grupo ya no existe, van al final', () => {
    const loose = groupLabels(labels, groups).at(-1);
    expect(loose?.labels.map((label) => label.id)).toEqual(['b', 'e']);
  });

  it('sin grupos todo va en una sola sección sin grupo', () => {
    expect(groupLabels(labels, [])).toEqual([{ group: null, labels }]);
    expect(groupLabels([], groups)).toEqual([]);
  });
});
