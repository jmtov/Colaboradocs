import type {
  CatalogLabel,
  LabelDetail,
  LabelDetailsInput,
  LabelGroup,
  LabelPermission,
  LabelRole,
} from '@colaboradocs/review-core';
import { createSignal } from 'solid-js';
import type { ReviewApi } from '../api/review.api';
import { describeLabelError } from './review.messages';

export type LabelOutcome = { ok: true } | { ok: false; message: string };

/** `idle`: aún no se pidió; `ready`: ya llegó el catálogo; `error`: no llegó (sin red o fallo del servidor). */
export type LabelsStatus = 'idle' | 'ready' | 'error';

/**
 * El catálogo de etiquetas y sus grupos, el mismo para tareas, documentos y presentaciones: casi no
 * cambia, se pide al entrar y tras cada cambio de un admin. `onChange` avisa a quien muestra etiquetas
 * (tareas, listas) para que vuelva a pedirlas, porque un renombre o un borrado las toca.
 */
export function createLabelsStore(api: ReviewApi, onChange: () => void) {
  const [labels, setLabels] = createSignal<CatalogLabel[]>([]);
  const [groups, setGroups] = createSignal<LabelGroup[]>([]);
  const [roles, setRoles] = createSignal<LabelRole[]>([]);
  // Sube con cada cambio del catálogo: lo que vive fuera del store (la lista de presentaciones) lo observa.
  const [revision, setRevision] = createSignal(0);
  const [status, setStatus] = createSignal<LabelsStatus>('idle');

  async function load() {
    // Cada lista por separado: si una falla, las otras se muestran (etiquetas sin grupos sigue sirviendo).
    // Sin la lista no se puede etiquetar ni filtrar por etiqueta; no es crítico.
    const [nextLabels, nextGroups, nextRoles] = await Promise.allSettled([
      api.fetchLabels(),
      api.fetchLabelGroups(),
      api.fetchLabelRoles(),
    ]);
    if (nextLabels.status === 'fulfilled') {
      setLabels(nextLabels.value);
      setStatus('ready');
    } else if (status() !== 'ready') {
      // Con un catálogo ya cargado, un fallo al refrescar no lo borra ni lo marca como caído.
      setStatus('error');
    }
    if (nextGroups.status === 'fulfilled') setGroups(nextGroups.value);
    if (nextRoles.status === 'fulfilled') setRoles(nextRoles.value);
  }

  /** Corre un cambio (de admins); salga bien o mal, vuelve a pedir el catálogo y avisa. */
  async function act(
    action: () => Promise<unknown>,
    what: 'etiqueta' | 'grupo' | 'rol' = 'etiqueta',
  ): Promise<LabelOutcome> {
    let outcome: LabelOutcome = { ok: true };
    try {
      await action();
    } catch (error) {
      outcome = { ok: false, message: describeLabelError(error, what) };
    }
    await load();
    setRevision((value) => value + 1);
    onChange();
    return outcome;
  }

  return {
    labels,
    groups,
    roles,
    revision,
    /** Si el catálogo llegó, falló o aún no se pidió: para que un tab distinga «sin etiquetas» de «no cargó». */
    status,
    load,
    create: (name: string, groupId: string | null = null) =>
      act(() => api.postLabel(name, groupId)),
    update: (id: string, change: { name?: string; groupId?: string | null }) =>
      act(() => api.patchLabel(id, change)),
    remove: (id: string) => act(() => api.deleteLabel(id)),
    createGroup: (name: string) => act(() => api.postLabelGroup(name), 'grupo'),
    renameGroup: (id: string, name: string) =>
      act(() => api.patchLabelGroup(id, name), 'grupo'),
    removeGroup: (id: string) => act(() => api.deleteLabelGroup(id), 'grupo'),
    createRole: (name: string, permissions: LabelPermission[]) =>
      act(() => api.postLabelRole(name, permissions), 'rol'),
    updateRole: (
      id: string,
      change: { name?: string; permissions?: LabelPermission[] },
    ) => act(() => api.patchLabelRole(id, change), 'rol'),
    removeRole: (id: string) => act(() => api.deleteLabelRole(id), 'rol'),
    /** Una etiqueta con su descripción y quién tiene qué rol (lanza si falla: quien la pide decide qué mostrar). */
    fetchDetail: (id: string): Promise<LabelDetail> => api.fetchLabel(id),
    /** Cambia la descripción, el icono o el color (lo que traiga `change`); vuelve a pedir el catálogo, que los lleva. */
    saveDetails: (id: string, change: LabelDetailsInput) =>
      act(() => api.patchLabelDetails(id, change)),
    /** Pone la lista completa de quién tiene qué rol. No toca el catálogo: no hace falta pedirlo de nuevo. */
    async saveAssignments(
      id: string,
      assignments: { roleId: string; personId: string }[],
    ): Promise<LabelOutcome> {
      try {
        await api.putLabelAssignments(id, assignments);
        return { ok: true };
      } catch (error) {
        return { ok: false, message: describeLabelError(error, 'etiqueta') };
      }
    },
  };
}
