import { describe, expect, it, vi } from 'vitest';
import { ApiRequestError, type ReviewApi } from '../api/review.api';
import { createLabelsStore } from './createLabelsStore';

const UNA = { id: 'l1', name: 'Una', groupId: null };
const GRUPO = { id: 'g1', name: 'Áreas' };

function fakeApi(overrides: Record<string, unknown> = {}) {
  return {
    fetchLabels: vi.fn(async () => [UNA]),
    fetchLabelGroups: vi.fn(async () => [GRUPO]),
    postLabel: vi.fn(async () => ({ id: 'l2', name: 'Otra', groupId: null })),
    patchLabel: vi.fn(async () => ({ ...UNA, name: 'Nueva' })),
    deleteLabel: vi.fn(async () => undefined),
    postLabelGroup: vi.fn(async () => GRUPO),
    patchLabelGroup: vi.fn(async () => GRUPO),
    deleteLabelGroup: vi.fn(async () => undefined),
    ...overrides,
  };
}

describe('createLabelsStore', () => {
  it('crear, cambiar y borrar vuelve a pedir el catálogo y avisa a quien muestra etiquetas', async () => {
    const api = fakeApi();
    const onChange = vi.fn();
    const store = createLabelsStore(api as unknown as ReviewApi, onChange);
    await store.load();
    expect(store.labels()).toEqual([UNA]);
    expect(store.groups()).toEqual([GRUPO]);
    expect(api.fetchLabels).toHaveBeenCalledTimes(1);

    expect((await store.create('Otra', 'g1')).ok).toBe(true);
    expect(api.postLabel).toHaveBeenCalledWith('Otra', 'g1');
    expect((await store.update('l1', { name: 'Nueva' })).ok).toBe(true);
    expect(api.patchLabel).toHaveBeenCalledWith('l1', { name: 'Nueva' });
    expect((await store.update('l1', { groupId: null })).ok).toBe(true);
    expect(api.patchLabel).toHaveBeenCalledWith('l1', { groupId: null });
    expect((await store.remove('l1')).ok).toBe(true);
    expect(api.deleteLabel).toHaveBeenCalledWith('l1');
    expect(api.fetchLabels).toHaveBeenCalledTimes(5);
    expect(onChange).toHaveBeenCalledTimes(4);
    expect(store.revision()).toBe(4);
  });

  it('si fallan los grupos, las etiquetas se ven igual (y al revés)', async () => {
    const down = vi.fn(async () => {
      throw new ApiRequestError('network', 0);
    });
    const noGroups = createLabelsStore(
      fakeApi({ fetchLabelGroups: down }) as unknown as ReviewApi,
      () => {},
    );
    await noGroups.load();
    expect(noGroups.labels()).toEqual([UNA]);
    expect(noGroups.groups()).toEqual([]);
    const noLabels = createLabelsStore(
      fakeApi({ fetchLabels: down }) as unknown as ReviewApi,
      () => {},
    );
    await noLabels.load();
    expect(noLabels.labels()).toEqual([]);
    expect(noLabels.groups()).toEqual([GRUPO]);
  });

  it('los grupos también recargan y avisan: borrar uno cambia a sus etiquetas', async () => {
    const api = fakeApi();
    const onChange = vi.fn();
    const store = createLabelsStore(api as unknown as ReviewApi, onChange);
    await store.load();
    expect((await store.createGroup('Áreas')).ok).toBe(true);
    expect((await store.renameGroup('g1', 'Frentes')).ok).toBe(true);
    expect((await store.removeGroup('g1')).ok).toBe(true);
    expect(api.postLabelGroup).toHaveBeenCalledWith('Áreas');
    expect(api.patchLabelGroup).toHaveBeenCalledWith('g1', 'Frentes');
    expect(api.deleteLabelGroup).toHaveBeenCalledWith('g1');
    expect(api.fetchLabels).toHaveBeenCalledTimes(4);
    expect(onChange).toHaveBeenCalledTimes(3);
  });

  it('un nombre repetido devuelve el motivo (de etiqueta o de grupo) y deja el catálogo como estaba', async () => {
    const taken = vi.fn(async () => {
      throw new ApiRequestError('name_taken', 409);
    });
    const api = fakeApi({ postLabel: taken, postLabelGroup: taken });
    const store = createLabelsStore(api as unknown as ReviewApi, () => {});
    await store.load();
    expect(await store.create('Una')).toEqual({
      ok: false,
      message: 'Ya hay una etiqueta con ese nombre.',
    });
    expect(await store.createGroup('Áreas')).toEqual({
      ok: false,
      message: 'Ya hay un grupo con ese nombre.',
    });
    expect(store.labels()).toEqual([UNA]);
  });
});
