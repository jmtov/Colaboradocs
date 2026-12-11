import { describe, expect, it } from 'vitest';
import {
  MAX_LABEL_ASSIGNMENTS,
  MAX_LABEL_DESCRIPTION_LENGTH,
  MAX_LABEL_ROLE_LENGTH,
} from './label.constants';
import {
  validateAssignmentsInput,
  validateLabelDescriptionInput,
  validateLabelRoleInput,
} from './label-role.utils';

describe('validateLabelRoleInput', () => {
  it('crea con nombre limpio y los permisos en el orden del catálogo, sin repetidos', () => {
    expect(
      validateLabelRoleInput({
        name: '  Responsable   de eje ',
        permissions: ['label:assign', 'label:edit', 'label:edit'],
      }),
    ).toEqual({
      ok: true,
      value: {
        name: 'Responsable de eje',
        permissions: ['label:edit', 'label:assign'],
      },
    });
  });

  it('al crear hace falta el nombre; los permisos son opcionales', () => {
    expect(validateLabelRoleInput({ permissions: [] }).ok).toBe(false);
    expect(validateLabelRoleInput({ name: 'Apoyo' })).toEqual({
      ok: true,
      value: { name: 'Apoyo' },
    });
  });

  it('rechaza un permiso fuera del catálogo, un nombre largo y algo que no es objeto', () => {
    expect(
      validateLabelRoleInput({ name: 'A', permissions: ['labels:admin'] }).ok,
    ).toBe(false);
    expect(
      validateLabelRoleInput({ name: 'x'.repeat(MAX_LABEL_ROLE_LENGTH + 1) })
        .ok,
    ).toBe(false);
    expect(validateLabelRoleInput([]).ok).toBe(false);
    expect(
      validateLabelRoleInput({ name: 'A', permissions: 'label:edit' }).ok,
    ).toBe(false);
  });

  it('al cambiar basta con una parte, pero no puede venir vacío', () => {
    expect(
      validateLabelRoleInput({ permissions: ['label:edit'] }, false),
    ).toEqual({ ok: true, value: { permissions: ['label:edit'] } });
    expect(validateLabelRoleInput({}, false).ok).toBe(false);
  });
});

describe('validateLabelDescriptionInput', () => {
  it('limpia el texto; vacío o null la quita', () => {
    expect(validateLabelDescriptionInput({ description: '  Salud  ' })).toEqual(
      {
        ok: true,
        value: { description: 'Salud' },
      },
    );
    expect(validateLabelDescriptionInput({ description: '   ' })).toEqual({
      ok: true,
      value: { description: null },
    });
    expect(validateLabelDescriptionInput({ description: null })).toEqual({
      ok: true,
      value: { description: null },
    });
  });

  it('rechaza lo que no es texto, lo que falta y lo largo', () => {
    expect(validateLabelDescriptionInput({}).ok).toBe(false);
    expect(validateLabelDescriptionInput({ description: 3 }).ok).toBe(false);
    expect(
      validateLabelDescriptionInput({
        description: 'x'.repeat(MAX_LABEL_DESCRIPTION_LENGTH + 1),
      }).ok,
    ).toBe(false);
    expect(
      validateLabelDescriptionInput({
        description: 'x'.repeat(MAX_LABEL_DESCRIPTION_LENGTH),
      }).ok,
    ).toBe(true);
  });
});

describe('validateAssignmentsInput', () => {
  it('acepta la lista, sin repetidos; vacía las quita todas', () => {
    expect(
      validateAssignmentsInput({
        assignments: [
          { roleId: 'r1', personId: 'p1' },
          { roleId: 'r1', personId: 'p1' },
          { roleId: 'r2', personId: 'p1' },
        ],
      }),
    ).toEqual({
      ok: true,
      value: {
        assignments: [
          { roleId: 'r1', personId: 'p1' },
          { roleId: 'r2', personId: 'p1' },
        ],
      },
    });
    expect(validateAssignmentsInput({ assignments: [] })).toEqual({
      ok: true,
      value: { assignments: [] },
    });
  });

  it('rechaza lo que no es lista, una entrada sin ids válidos y pasarse del tope', () => {
    expect(validateAssignmentsInput({}).ok).toBe(false);
    expect(
      validateAssignmentsInput({ assignments: [{ roleId: 'r1' }] }).ok,
    ).toBe(false);
    expect(
      validateAssignmentsInput({
        assignments: [{ roleId: 'R 1', personId: 'p1' }],
      }).ok,
    ).toBe(false);
    const many = Array.from(
      { length: MAX_LABEL_ASSIGNMENTS + 1 },
      (_, index) => ({
        roleId: 'r1',
        personId: `p${index}`,
      }),
    );
    expect(validateAssignmentsInput({ assignments: many }).ok).toBe(false);
  });
});

describe('validateLabelDescriptionInput: icono y color', () => {
  it('acepta un icono y un color del catálogo, y null/vacío los quita', () => {
    expect(
      validateLabelDescriptionInput({ icon: 'shield', color: 'purple' }),
    ).toEqual({ ok: true, value: { icon: 'shield', color: 'purple' } });
    expect(validateLabelDescriptionInput({ icon: '', color: null })).toEqual({
      ok: true,
      value: { icon: null, color: null },
    });
  });

  it('rechaza un color que no es del catálogo y un icono con caracteres raros', () => {
    expect(validateLabelDescriptionInput({ color: 'fucsia' }).ok).toBe(false);
    expect(validateLabelDescriptionInput({ color: '#ff0000' }).ok).toBe(false);
    expect(validateLabelDescriptionInput({ icon: '<svg>' }).ok).toBe(false);
    expect(validateLabelDescriptionInput({ icon: 'x'.repeat(41) }).ok).toBe(
      false,
    );
  });

  it('sin nada que cambiar es un error', () => {
    expect(validateLabelDescriptionInput({}).ok).toBe(false);
    expect(validateLabelDescriptionInput(null).ok).toBe(false);
  });
});
