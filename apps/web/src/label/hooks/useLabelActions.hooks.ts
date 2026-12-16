import {
  type CatalogLabel,
  can,
  type LabelColorId,
  type LabelGroup,
  type LabelRole,
} from '@colaboradocs/review-core';
import { useOverlay, useReview, useSnackbar } from '@colaboradocs/review-ui';
import { useOverlay as useDialogs } from '@enrique/ui';
import { usePersonAvatar } from '@/person/person.hooks';
import { personItems } from '@/person/person.utils';
import type { SaveOutcome } from '@/shared/form/form.types';
import LabelFormSheet from '../components/LabelFormSheet/LabelFormSheet';
import LabelGroupFormSheet from '../components/LabelGroupFormSheet/LabelGroupFormSheet';
import LabelRoleFormSheet from '../components/LabelRoleFormSheet/LabelRoleFormSheet';
import {
  type AssignmentsFormValue,
  assignmentsByRole,
  assignmentsToList,
  type LabelFormFields,
  type LabelFormValue,
  type LabelRoleFormValue,
  sameAssignments,
} from '../label.utils';

/**
 * Lo que un admin hace con etiquetas y grupos (crear, editar, borrar), igual venga de la pantalla de etiquetas, de una
 * hoja de selección o de un formulario: abre el formulario de la entidad en su hoja y lo guarda. Quien lo llama recibe
 * la entidad ya guardada, o nada si se cancela. Un fallo del guardado lo muestra el formulario, que sigue abierto.
 */
export function useLabelActions() {
  const review = useReview();
  const snackbar = useSnackbar();
  const overlay = useOverlay();
  const dialogs = useDialogs();
  const avatarOf = usePersonAvatar();
  const me = () => review.snapshot()?.me ?? review.session()?.reviewer;

  const labels = () => review.labels.labels();
  const groups = () => review.labels.groups();
  const roles = () => review.labels.roles();

  /** Un fallo al borrar no tiene formulario donde mostrarse: va al aviso de arriba. */
  async function settle(outcome: Promise<SaveOutcome>): Promise<boolean> {
    const result = await outcome;
    if (!result.ok && result.message) snackbar.error(result.message);
    return result.ok;
  }

  /** Lo que ya tiene guardado una etiqueta, para mandar solo lo que cambió. */
  type LabelBase = {
    name: string;
    groupId: string | null;
    description: string;
    icon: string | null;
    color: LabelColorId | null;
  };

  /**
   * Guarda el formulario de una etiqueta por partes (nombre y grupo, descripción con icono y color, responsables),
   * solo lo que cambió respecto de `base`, y se detiene en la primera que falla. Es el mismo guardado al crear y al editar.
   */
  async function saveLabelValue(
    id: string,
    value: LabelFormValue,
    base: LabelBase,
    fields: LabelFormFields,
    current: AssignmentsFormValue,
  ): Promise<SaveOutcome> {
    const change = {
      ...(fields.name && value.name !== base.name ? { name: value.name } : {}),
      ...(fields.name && value.groupId !== base.groupId
        ? { groupId: value.groupId }
        : {}),
    };
    if (Object.keys(change).length > 0) {
      const outcome = await review.labels.update(id, change);
      if (!outcome.ok) return outcome;
    }
    // Descripción, icono y color van en una sola llamada, con lo que cambió.
    const text = value.description.trim();
    const details = fields.description
      ? {
          ...(text !== base.description.trim()
            ? { description: text || null }
            : {}),
          ...(value.icon !== base.icon ? { icon: value.icon } : {}),
          ...(value.color !== base.color ? { color: value.color } : {}),
        }
      : {};
    if (Object.keys(details).length > 0) {
      const outcome = await review.labels.saveDetails(id, details);
      if (!outcome.ok) return outcome;
    }
    if (fields.assignments && !sameAssignments(value.assignments, current)) {
      return review.labels.saveAssignments(
        id,
        assignmentsToList(value.assignments),
      );
    }
    return { ok: true };
  }

  /** Las personas que se pueden elegir como responsables, como items de la hoja. */
  function peopleItems() {
    return personItems(
      review.tasks.people(),
      me()?.id ?? '',
      undefined,
      avatarOf,
    );
  }

  return {
    /** Solo quien tiene `labels:admin` crea, edita o borra. */
    canManage: () => {
      const reviewer = me();
      return reviewer !== undefined && can(reviewer, 'labels:admin');
    },

    /**
     * Crear usa el mismo formulario que editar, con todos los campos: se crea la etiqueta (nombre y grupo) y enseguida se
     * le guarda lo demás. Si esa segunda parte falla, la etiqueta ya existe: el formulario sigue abierto y al reintentar
     * solo guarda lo que falta, sin crear otra.
     */
    async createLabel(
      groupId: string | null = null,
    ): Promise<CatalogLabel | undefined> {
      const assignable = roles().length > 0;
      const fields: LabelFormFields = {
        name: true,
        description: true,
        assignments: assignable,
      };
      if (assignable) await review.tasks.loadPeople();
      let created: CatalogLabel | undefined;
      const saved = await overlay.sheet(LabelFormSheet, {
        defaultGroupId: groupId,
        fields,
        roles: roles(),
        people: assignable ? peopleItems() : [],
        assignments: {},
        onSave: async (value: LabelFormValue): Promise<SaveOutcome> => {
          if (!created) {
            const known = new Set(labels().map((label) => label.id));
            const outcome = await review.labels.create(
              value.name,
              value.groupId,
            );
            if (!outcome.ok) return outcome;
            created = labels().find((label) => !known.has(label.id));
          }
          if (!created) return { ok: true };
          return saveLabelValue(
            created.id,
            value,
            {
              name: created.name,
              groupId: created.groupId ?? null,
              description: '',
              icon: null,
              color: null,
            },
            fields,
            {},
          );
        },
      });
      return saved ? created : undefined;
    },

    /**
     * El formulario de la etiqueta, el mismo para quien administra y para quien la cuida: cada quien ve solo lo que
     * puede cambiar (nombre y grupo con `labels:admin`; descripción con `label:edit`; responsables con `label:assign`
     * en esa etiqueta). Lo guarda por partes y se detiene en la primera que falla.
     */
    async editLabel(id: string): Promise<CatalogLabel | undefined> {
      const label = labels().find((item) => item.id === id);
      if (!label) return undefined;
      const reviewer = me();
      const canManage = reviewer !== undefined && can(reviewer, 'labels:admin');
      // Sin el detalle (el servidor no lo da) queda lo que siempre hubo: nombre y grupo, si se administra.
      const detail = await review.labels.fetchDetail(id).catch(() => undefined);
      const fields: LabelFormFields = {
        name: canManage,
        description: detail?.canEdit === true,
        assignments: detail?.canAssign === true && roles().length > 0,
      };
      if (!fields.name && !fields.description && !fields.assignments) {
        snackbar.error('No tienes permiso para cambiar esta etiqueta.');
        return undefined;
      }
      if (fields.assignments) await review.tasks.loadPeople();
      const current = assignmentsByRole(detail?.assignments ?? []);
      const description = detail?.description ?? label.description ?? '';
      const saved = await overlay.sheet(LabelFormSheet, {
        label: { ...label, description: description || null },
        fields,
        roles: roles(),
        people: fields.assignments ? peopleItems() : [],
        assignments: current,
        onSave: (value: LabelFormValue) =>
          saveLabelValue(
            id,
            value,
            {
              name: label.name,
              groupId: label.groupId ?? null,
              description,
              icon: label.icon ?? null,
              color: label.color ?? null,
            },
            fields,
            current,
          ),
      });
      return saved ? labels().find((item) => item.id === id) : undefined;
    },

    async removeLabel(id: string): Promise<boolean> {
      const label = labels().find((item) => item.id === id);
      if (!label) return false;
      const confirmed = await dialogs.confirm({
        title: `Eliminar «${label.name}»`,
        message:
          'Las tareas, documentos y presentaciones que la llevan no se borran: se quedan sin ella.',
        confirmLabel: 'Eliminar',
        tone: 'danger',
      });
      if (!confirmed) return false;
      return settle(review.labels.remove(id));
    },

    async createGroup(): Promise<LabelGroup | undefined> {
      let created: LabelGroup | undefined;
      const saved = await overlay.sheet(LabelGroupFormSheet, {
        onSave: async (name: string) => {
          const known = new Set(groups().map((group) => group.id));
          const outcome = await review.labels.createGroup(name);
          if (outcome.ok) {
            created = groups().find((group) => !known.has(group.id));
          }
          return outcome;
        },
      });
      return saved ? created : undefined;
    },

    async renameGroup(id: string): Promise<LabelGroup | undefined> {
      const group = groups().find((item) => item.id === id);
      if (!group) return undefined;
      const saved = await overlay.sheet(LabelGroupFormSheet, {
        group,
        onSave: async (name: string): Promise<SaveOutcome> =>
          name === group.name
            ? { ok: true }
            : review.labels.renameGroup(id, name),
      });
      return saved ? groups().find((item) => item.id === id) : undefined;
    },

    async removeGroup(id: string): Promise<boolean> {
      const group = groups().find((item) => item.id === id);
      if (!group) return false;
      const confirmed = await dialogs.confirm({
        title: `Eliminar el grupo «${group.name}»`,
        message: 'Sus etiquetas no se borran: se quedan sin grupo.',
        confirmLabel: 'Eliminar',
        tone: 'danger',
      });
      if (!confirmed) return false;
      return settle(review.labels.removeGroup(id));
    },

    async createRole(): Promise<LabelRole | undefined> {
      let created: LabelRole | undefined;
      const saved = await overlay.sheet(LabelRoleFormSheet, {
        onSave: async (value: LabelRoleFormValue) => {
          const known = new Set(roles().map((role) => role.id));
          const outcome = await review.labels.createRole(
            value.name,
            value.permissions,
          );
          if (outcome.ok) created = roles().find((role) => !known.has(role.id));
          return outcome;
        },
      });
      return saved ? created : undefined;
    },

    async editRole(id: string): Promise<LabelRole | undefined> {
      const role = roles().find((item) => item.id === id);
      if (!role) return undefined;
      const saved = await overlay.sheet(LabelRoleFormSheet, {
        role,
        onSave: async (value: LabelRoleFormValue): Promise<SaveOutcome> => {
          // Solo lo que cambió: renombrar no toca los permisos ni al revés.
          const samePermissions =
            value.permissions.length === role.permissions.length &&
            value.permissions.every((permission) =>
              role.permissions.includes(permission),
            );
          const change = {
            ...(value.name !== role.name ? { name: value.name } : {}),
            ...(samePermissions ? {} : { permissions: value.permissions }),
          };
          if (Object.keys(change).length === 0) return { ok: true };
          return review.labels.updateRole(id, change);
        },
      });
      return saved ? roles().find((item) => item.id === id) : undefined;
    },

    async removeRole(id: string): Promise<boolean> {
      const role = roles().find((item) => item.id === id);
      if (!role) return false;
      const confirmed = await dialogs.confirm({
        title: `Eliminar el rol «${role.name}»`,
        message:
          'Se quita de todas las etiquetas donde lo tenían: las personas y las etiquetas siguen, sin ese rol.',
        confirmLabel: 'Eliminar',
        tone: 'danger',
      });
      if (!confirmed) return false;
      return settle(review.labels.removeRole(id));
    },
  };
}
