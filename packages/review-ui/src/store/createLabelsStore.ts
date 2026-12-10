import type { CatalogLabel, LabelGroup } from '@colaboradocs/review-core';
import { createSignal } from 'solid-js';
import type { ReviewApi } from '../api/review.api';
import { describeLabelError } from './review.messages';

export type LabelOutcome = { ok: true } | { ok: false; message: string };

/**
 * El catálogo de etiquetas y sus grupos, el mismo para tareas, documentos y presentaciones: casi no
 * cambia, se pide al entrar y tras cada cambio de un admin. `onChange` avisa a quien muestra etiquetas
 * (tareas, listas) para que vuelva a pedirlas, porque un renombre o un borrado las toca.
 */
export function createLabelsStore(api: ReviewApi, onChange: () => void) {
  const [labels, setLabels] = createSignal<CatalogLabel[]>([]);
  const [groups, setGroups] = createSignal<LabelGroup[]>([]);
  // Sube con cada cambio del catálogo: lo que vive fuera del store (la lista de presentaciones) lo observa.
  const [revision, setRevision] = createSignal(0);

  async function load() {
    // Cada lista por separado: si una falla, la otra se muestra (etiquetas sin grupos sigue sirviendo).
    // Sin la lista no se puede etiquetar ni filtrar por etiqueta; no es crítico.
    const [nextLabels, nextGroups] = await Promise.allSettled([
      api.fetchLabels(),
      api.fetchLabelGroups(),
    ]);
    if (nextLabels.status === 'fulfilled') setLabels(nextLabels.value);
    if (nextGroups.status === 'fulfilled') setGroups(nextGroups.value);
  }

  /** Corre un cambio (de admins); salga bien o mal, vuelve a pedir el catálogo y avisa. */
  async function act(
    action: () => Promise<unknown>,
    what: 'etiqueta' | 'grupo' = 'etiqueta',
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
    revision,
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
  };
}
