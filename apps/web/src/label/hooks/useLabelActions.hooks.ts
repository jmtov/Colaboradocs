import {
  type CatalogLabel,
  can,
  type LabelGroup,
} from '@colaboradocs/review-core';
import {
  ConfirmSheet,
  useOverlay,
  useReview,
  useSnackbar,
} from '@colaboradocs/review-ui';
import type { SaveOutcome } from '@/shared/form/form.types';
import LabelFormSheet from '../components/LabelFormSheet/LabelFormSheet';
import LabelGroupFormSheet from '../components/LabelGroupFormSheet/LabelGroupFormSheet';
import type { LabelFormValue } from '../label.utils';

/**
 * Lo que un admin hace con etiquetas y grupos (crear, editar, borrar), igual venga de la pantalla de etiquetas, de una
 * hoja de selección o de un formulario: abre el formulario de la entidad en su hoja y lo guarda. Quien lo llama recibe
 * la entidad ya guardada, o nada si se cancela. Un fallo del guardado lo muestra el formulario, que sigue abierto.
 */
export function useLabelActions() {
  const review = useReview();
  const snackbar = useSnackbar();
  const overlay = useOverlay();
  const me = () => review.snapshot()?.me ?? review.session()?.reviewer;

  const labels = () => review.labels.labels();
  const groups = () => review.labels.groups();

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

    async editLabel(id: string): Promise<CatalogLabel | undefined> {
      const label = labels().find((item) => item.id === id);
      if (!label) return undefined;
      const saved = await overlay.sheet(LabelFormSheet, {
        label,
        onSave: async (value: LabelFormValue): Promise<SaveOutcome> => {
          // Solo lo que cambió: renombrar no toca el grupo ni al revés.
          const change = {
            ...(value.name !== label.name ? { name: value.name } : {}),
            ...(value.groupId !== label.groupId
              ? { groupId: value.groupId }
              : {}),
          };
          if (Object.keys(change).length === 0) return { ok: true };
          return review.labels.update(id, change);
        },
      });
      return saved ? labels().find((item) => item.id === id) : undefined;
    },

    async removeLabel(id: string): Promise<boolean> {
      const label = labels().find((item) => item.id === id);
      if (!label) return false;
      const confirmed = await overlay.sheet(ConfirmSheet, {
        title: `Eliminar «${label.name}»`,
        message:
          'Las tareas, documentos y presentaciones que la llevan no se borran: se quedan sin ella.',
        confirmLabel: 'Eliminar',
        danger: true,
      });
      if (confirmed !== true) return false;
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
      const confirmed = await overlay.sheet(ConfirmSheet, {
        title: `Eliminar el grupo «${group.name}»`,
        message: 'Sus etiquetas no se borran: se quedan sin grupo.',
        confirmLabel: 'Eliminar',
        danger: true,
      });
      if (confirmed !== true) return false;
      return settle(review.labels.removeGroup(id));
    },
  };
}
