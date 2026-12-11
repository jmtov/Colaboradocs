import { describe, expect, it } from 'vitest';
import {
  assignmentsByRole,
  assignmentsToList,
  describePermissions,
  roleFormErrors,
} from './label.utils';

describe('asignaciones de una etiqueta', () => {
  it('se agrupan por rol y vuelven a la lista de la API sin perder a nadie', () => {
    const assignments = [
      { roleId: 'lead', person: { id: 'ana' } },
      { roleId: 'support', person: { id: 'ana' } },
      { roleId: 'support', person: { id: 'luis' } },
    ];
    const byRole = assignmentsByRole(assignments);
    expect(byRole).toEqual({ lead: ['ana'], support: ['ana', 'luis'] });
    expect(assignmentsToList(byRole)).toEqual([
      { roleId: 'lead', personId: 'ana' },
      { roleId: 'support', personId: 'ana' },
      { roleId: 'support', personId: 'luis' },
    ]);
  });

  it('un rol sin personas no genera asignaciones', () => {
    expect(assignmentsToList({ lead: [], support: ['luis'] })).toEqual([
      { roleId: 'support', personId: 'luis' },
    ]);
    expect(assignmentsByRole([])).toEqual({});
  });
});

describe('roles de etiqueta', () => {
  it('el nombre es obligatorio', () => {
    expect(roleFormErrors({ name: '  ' }).name).toBeDefined();
    expect(roleFormErrors({ name: 'Apoyo' })).toEqual({});
  });

  it('los permisos se describen en palabras; sin ninguno, solo figura', () => {
    expect(describePermissions([])).toBe('Solo figura');
    expect(describePermissions(['label:edit'])).toBe('Editar la descripción');
    expect(describePermissions(['label:assign', 'label:edit'])).toBe(
      'Editar la descripción, Cambiar responsables',
    );
  });
});
