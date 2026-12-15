import {
  type CatalogLabel,
  can,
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

  return {
    /** Solo quien tiene `labels:admin` crea, edita o borra. */
    canManage: () => {
      const reviewer = me();
      return reviewer !== undefined && can(reviewer, 'labels:admin');
    },

    async createLabel(
      groupId: string | null = null,
    ): Promise<CatalogLabel | undefined> {
      let created: CatalogLabel | undefined;
      const saved = await overlay.sheet(LabelFormSheet, {
        defaultGroupId: groupId,
        onSave: async (value: LabelFormValue) => {
          const known = new Set(labels().map((label) => label.id));
          const outcome = await review.labels.create(value.name, value.groupId);
          if (outcome.ok) {
            created = labels().find((label) => !known.has(label.id));
          }
          return outcome;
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
        people: fields.assignments
          ? personItems(
              review.tasks.people(),
              me()?.id ?? '',
              undefined,
              avatarOf,
            )
          : [],
        assignments: current,
        onSave: async (value: LabelFormValue): Promise<SaveOutcome> => {
          // Solo lo que cambió: renombrar no toca el grupo ni la descripción, y al revés.
          const change = {
            ...(fields.name && value.name !== label.name
              ? { name: value.name }
              : {}),
            ...(fields.name && value.groupId !== label.groupId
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
                ...(text !== description.trim()
                  ? { description: text || null }
                  : {}),
                ...(value.icon !== (label.icon ?? null)
                  ? { icon: value.icon }
                  : {}),
                ...(value.color !== (label.color ?? null)
                  ? { color: value.color }
                  : {}),
              }
            : {};
          if (Object.keys(details).length > 0) {
            const outcome = await review.labels.saveDetails(id, details);
            if (!outcome.ok) return outcome;
          }
          if (
            fields.assignments &&
            !sameAssignments(value.assignments, current)
          ) {
            return review.labels.saveAssignments(
              id,
              assignmentsToList(value.assignments),
            );
          }
          return { ok: true };
        },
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
