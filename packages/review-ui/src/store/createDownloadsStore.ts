import type { Task } from '@colaboradocs/review-core';
import { type SnapshotStore, scopedKey } from '@enrique/offline-kit/cache';
import { createSignal } from 'solid-js';
import type { ReviewApi } from '../api/review.api';
import { describeDownloadError } from './review.messages';

export type DownloadKind = 'document' | 'task';

export type DownloadOutcome = { ok: true } | { ok: false; message: string };

/** Lo que queda anotado de algo descargado; sirve para listarlo sin red y para quitarlo entero. */
export type DownloadMarker = {
  kind: DownloadKind;
  id: string;
  title: string;
  /** Direcciones de las imágenes de un documento (para quitarlas con él). */
  images: string[];
  /** La tarea tal como estaba al descargarla (una ajena no está en «mis tareas»). */
  task?: Task;
};

export type DownloadEntry = DownloadMarker & { savedAt: number };

const MARKER_PREFIX = 'download:';

const markerKey = (kind: DownloadKind, id: string) =>
  `${MARKER_PREFIX}${kind}:${id}`;

/** Las claves de las copias que lleva un documento o una tarea (sin las imágenes, que se reparten). */
function resourceKeys(kind: DownloadKind, id: string): string[] {
  return kind === 'document'
    ? [`doc:${id}:content`, `doc:${id}:review`, `doc:${id}:tasks`]
    : [`task:${id}:comments`];
}

type Deps = {
  api: Pick<ReviewApi, 'downloadDocument' | 'downloadTask'>;
  store: SnapshotStore;
  /** Quién es la persona; null = sin sesión. */
  scope: () => string | null;
};

/** Lo que la persona pidió tener sin conexión: qué es, cuándo se guardó, y bajar o quitar una copia. */
export function createDownloadsStore(deps: Deps) {
  const { api, store } = deps;
  const [entries, setEntries] = createSignal<DownloadEntry[]>([]);
  const [busy, setBusy] = createSignal<string[]>([]);

  const same = (entry: DownloadEntry, kind: DownloadKind, id: string) =>
    entry.kind === kind && entry.id === id;

  function setBusyFor(key: string, on: boolean) {
    setBusy((current) =>
      on ? [...current, key] : current.filter((item) => item !== key),
    );
  }

  /** Lee del almacén lo ya descargado (al entrar, o al recuperar la sesión). */
  async function load() {
    const scope = deps.scope();
    if (scope === null) return;
    try {
      const keys = await store.keys(scopedKey(scope, MARKER_PREFIX));
      const found = await Promise.all(
        keys.map((key) => store.get<DownloadMarker>(key)),
      );
      // Si mientras se leía cerró sesión o entró otra persona, esto ya no vale.
      if (deps.scope() !== scope) return;
      setEntries(
        found.flatMap((snapshot) =>
          snapshot ? [{ ...snapshot.value, savedAt: snapshot.savedAt }] : [],
        ),
      );
    } catch {
      // Sin almacén legible: nada descargado.
    }
  }

  /** Olvida lo que se mostraba (cerró sesión); las copias las borra quien cierra la sesión. */
  function reset() {
    setEntries([]);
    setBusy([]);
  }

  function find(kind: DownloadKind, id: string) {
    return entries().find((entry) => same(entry, kind, id));
  }

  async function download(
    kind: DownloadKind,
    id: string,
    info: { title: string; task?: Task },
  ): Promise<DownloadOutcome> {
    const scope = deps.scope();
    if (scope === null) return { ok: false, message: 'Ingresa tu PIN.' };
    const key = `${kind}:${id}`;
    setBusyFor(key, true);
    try {
      let images: string[] = [];
      if (kind === 'document') images = (await api.downloadDocument(id)).images;
      else await api.downloadTask(id);
      const marker: DownloadMarker = {
        kind,
        id,
        title: info.title,
        images,
        task: info.task,
      };
      if (deps.scope() !== scope) return { ok: true };
      await store.put(scopedKey(scope, markerKey(kind, id)), marker);
      const saved = await store.get(scopedKey(scope, markerKey(kind, id)));
      setEntries((current) => [
        ...current.filter((entry) => !same(entry, kind, id)),
        { ...marker, savedAt: saved?.savedAt ?? Date.now() },
      ]);
      return { ok: true };
    } catch (error) {
      return { ok: false, message: describeDownloadError(error) };
    } finally {
      setBusyFor(key, false);
    }
  }

  async function remove(kind: DownloadKind, id: string): Promise<void> {
    const scope = deps.scope();
    if (scope === null) return;
    const entry = find(kind, id);
    const others = entries().filter((item) => !same(item, kind, id));
    // Una imagen se queda mientras otro documento descargado la use.
    const stillUsed = new Set(others.flatMap((item) => item.images));
    const orphanImages = (entry?.images ?? []).filter(
      (src) => !stillUsed.has(src),
    );
    const keys = [
      markerKey(kind, id),
      ...resourceKeys(kind, id),
      ...orphanImages.map((src) => `image:${src}`),
    ];
    setEntries(others);
    await Promise.all(
      keys.map((key) =>
        store.remove(scopedKey(scope, key)).catch(() => undefined),
      ),
    );
  }

  return {
    entries,
    has: (kind: DownloadKind, id: string) => find(kind, id) !== undefined,
    savedAt: (kind: DownloadKind, id: string) =>
      find(kind, id)?.savedAt ?? null,
    busy: (kind: DownloadKind, id: string) => busy().includes(`${kind}:${id}`),
    load,
    reset,
    download,
    remove,
  };
}

export type DownloadsStore = ReturnType<typeof createDownloadsStore>;
