import { describe, expect, it, vi } from 'vitest';
import { ApiRequestError, type ReviewApi } from '../api/review.api';
import { createLabelsStore } from './createLabelsStore';

const UNA = { id: 'l1', name: 'Una', groupId: null, description: null };
const GRUPO = { id: 'g1', name: 'Áreas' };
const ROL = {
  id: 'r1',
  name: 'Responsable',
  permissions: ['label:edit'] as const,
};

function fakeApi(overrides: Record<string, unknown> = {}) {
  return {
    fetchLabels: vi.fn(async () => [UNA]),
    fetchLabelGroups: vi.fn(async () => [GRUPO]),
    fetchLabelRoles: vi.fn(async () => [ROL]),
    postLabelRole: vi.fn(async () => ROL),
    patchLabelRole: vi.fn(async () => ROL),
    deleteLabelRole: vi.fn(async () => undefined),
    putLabelAssignments: vi.fn(async () => []),
    patchLabelDetails: vi.fn(async () => UNA),
    postLabel: vi.fn(async () => ({
      id: 'l2',
      name: 'Otra',
      groupId: null,
      description: null,
    })),
    patchLabel: vi.fn(async () => ({ ...UNA, name: 'Nueva' })),
    deleteLabel: vi.fn(async () => undefined),
    postLabelGroup: vi.fn(async () => GRUPO),
    patchLabelGroup: vi.fn(async () => GRUPO),
    deleteLabelGroup: vi.fn(async () => undefined),
    ...overrides,
  };
}

describe('createLabelsStore: estado de la carga', () => {
  it('pasa de idle a ready al llegar el catálogo', async () => {
    const store = createLabelsStore(fakeApi() as unknown as ReviewApi, vi.fn());
    expect(store.status()).toBe('idle');
    await store.load();
    expect(store.status()).toBe('ready');
  });

  it('si no llega, queda en error y se recupera al reintentar', async () => {
    const fetchLabels = vi
      .fn()
      .mockRejectedValueOnce(new Error('sin red'))
      .mockResolvedValue([UNA]);
    const store = createLabelsStore(
      fakeApi({ fetchLabels }) as unknown as ReviewApi,
      vi.fn(),
    );
    await store.load();
    expect(store.status()).toBe('error');
    expect(store.labels()).toEqual([]);
    await store.load();
    expect(store.status()).toBe('ready');
  });

  it('un fallo al refrescar no tumba un catálogo ya cargado', async () => {
    const fetchLabels = vi
      .fn()
      .mockResolvedValueOnce([UNA])
      .mockRejectedValue(new Error('sin red'));
    const store = createLabelsStore(
      fakeApi({ fetchLabels }) as unknown as ReviewApi,
      vi.fn(),
    );
    await store.load();
    await store.load();
    expect(store.status()).toBe('ready');
    expect(store.labels()).toEqual([UNA]);
  });
});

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

  it('los roles se cargan con el catálogo; si fallan, las etiquetas se ven igual', async () => {
    const ok = createLabelsStore(fakeApi() as unknown as ReviewApi, () => {});
    await ok.load();
    expect(ok.roles()).toEqual([ROL]);
    const down = createLabelsStore(
      fakeApi({
        fetchLabelRoles: vi.fn(async () => {
          throw new ApiRequestError('network', 0);
        }),
      }) as unknown as ReviewApi,
      () => {},
    );
    await down.load();
    expect(down.labels()).toEqual([UNA]);
    expect(down.roles()).toEqual([]);
  });

  it('crear, cambiar y borrar un rol vuelve a pedir el catálogo y avisa', async () => {
    const api = fakeApi();
    const onChange = vi.fn();
    const store = createLabelsStore(api as unknown as ReviewApi, onChange);
    expect((await store.createRole('Apoyo', ['label:edit'])).ok).toBe(true);
    expect(api.postLabelRole).toHaveBeenCalledWith('Apoyo', ['label:edit']);
    expect((await store.updateRole('r1', { permissions: [] })).ok).toBe(true);
    expect(api.patchLabelRole).toHaveBeenCalledWith('r1', { permissions: [] });
    expect((await store.removeRole('r1')).ok).toBe(true);
    expect(api.deleteLabelRole).toHaveBeenCalledWith('r1');
    expect(api.fetchLabelRoles).toHaveBeenCalledTimes(3);
    expect(onChange).toHaveBeenCalledTimes(3);
  });

  it('un rol con nombre repetido o sin permiso explica el motivo', async () => {
    const taken = createLabelsStore(
      fakeApi({
        postLabelRole: vi.fn(async () => {
          throw new ApiRequestError('name_taken', 409);
        }),
      }) as unknown as ReviewApi,
      () => {},
    );
    expect(await taken.createRole('Apoyo', [])).toEqual({
      ok: false,
      message: 'Ya hay un rol con ese nombre.',
    });
    const denied = createLabelsStore(
      fakeApi({
        patchLabelDetails: vi.fn(async () => {
          throw new ApiRequestError('forbidden', 403);
        }),
      }) as unknown as ReviewApi,
      () => {},
    );
    expect(await denied.saveDetails('l1', { description: 'x' })).toEqual({
      ok: false,
      message: 'No tienes permiso para hacer eso.',
    });
  });

  it('guardar los datos de la etiqueta vuelve a pedir el catálogo; guardar responsables no lo toca', async () => {
    const api = fakeApi();
    const store = createLabelsStore(api as unknown as ReviewApi, () => {});
    expect((await store.saveDetails('l1', { description: 'Texto' })).ok).toBe(
      true,
    );
    expect(api.patchLabelDetails).toHaveBeenCalledWith('l1', {
      description: 'Texto',
    });
    expect(api.fetchLabels).toHaveBeenCalledTimes(1);
    const assignments = [{ roleId: 'r1', personId: 'p1' }];
    expect((await store.saveAssignments('l1', assignments)).ok).toBe(true);
    expect(api.putLabelAssignments).toHaveBeenCalledWith('l1', assignments);
    expect(api.fetchLabels).toHaveBeenCalledTimes(1);
  });
});
