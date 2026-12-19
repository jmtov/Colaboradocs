import {
  countKinds,
  type DocumentKind,
  type DocumentListItem,
  type DraftListItem,
  filterDocuments,
  sortDocuments,
} from '@colaboradocs/review-core';
import { useReview } from '@colaboradocs/review-ui';
import { useOverlay } from '@enrique/ui';
import { createEffect, createMemo, createSignal, onMount } from 'solid-js';
import DocumentFormSheet from '@/document/components/DocumentFormSheet/DocumentFormSheet';
import UploadSheet from '@/document/components/UploadSheet/UploadSheet';
import FiltersSheet from '../FiltersSheet/FiltersSheet';

/** Estado y acciones del tab de documentos: los documentos ordenados y filtrados, los archivados (solo admins) y subir uno nuevo. */
export function useDocumentsTab(
  documents: () => DocumentListItem[],
  isAdmin: () => boolean,
) {
  const review = useReview();
  const overlay = useOverlay();
  const [archived, setArchived] = createSignal<DocumentListItem[]>([]);
  const [drafts, setDrafts] = createSignal<DraftListItem[]>([]);
  const [query, setQuery] = createSignal('');
  const [kind, setKind] = createSignal<DocumentKind | null>(null);
  const [labelId, setLabelId] = createSignal<string | null>(null);
  const [downloaded, setDownloaded] = createSignal(false);
  const isDownloaded = (item: DocumentListItem) =>
    review.downloads.has('document', item.id);
  // Las etiquetas se piden al entrar (casi no cambian).
  onMount(() => void review.labels.load());
  const sorted = createMemo(() => sortDocuments(documents()));
  const kinds = createMemo(() => countKinds(documents()));
  // Si ya no queda ningún documento del tipo filtrado (p. ej. se archivó el último), el filtro se suelta.
  createEffect(() => {
    const current = kind();
    if (current && !kinds().some((entry) => entry.kind === current)) {
      setKind(null);
    }
  });
  // Si la etiqueta filtrada se borró del catálogo, el filtro se suelta.
  createEffect(() => {
    const current = labelId();
    const catalog = review.labels.labels();
    if (
      current &&
      catalog.length > 0 &&
      !catalog.some((l) => l.id === current)
    ) {
      setLabelId(null);
    }
  });
  const visible = createMemo(() => {
    const found = filterDocuments(sorted(), {
      query: query(),
      kind: kind(),
      labelId: labelId(),
    });
    return downloaded() ? found.filter(isDownloaded) : found;
  });

  // Los archivados se piden al entrar y cada vez que cambia la lista (p. ej. tras archivar uno).
  createEffect(() => {
    documents();
    if (!isAdmin()) return;
    review
      .fetchArchivedDocuments()
      .then(setArchived)
      .catch(() => setArchived([]));
  });

  // Los borradores se piden al entrar; quien crea ve los suyos, un admin todos.
  onMount(() => {
    review
      .fetchDrafts()
      .then(setDrafts)
      .catch(() => setDrafts([]));
  });

  return {
    drafts,
    query,
    setQuery,
    setKind,
    kinds,
    visible,
    labels: review.labels.labels,
    /** Hay algo por lo que filtrar: más de un tipo, etiquetas o documentos descargados. */
    canFilter: () =>
      kinds().length > 1 ||
      review.labels.labels().length > 0 ||
      downloaded() ||
      documents().some(isDownloaded),
    /** Lo filtrado ahora, para el botón que lo quita («Acta · Salud»). */
    activeLabel: (): string | null => {
      const parts = [
        kinds().find((entry) => entry.kind === kind())?.title,
        review.labels.labels().find((item) => item.id === labelId())?.name,
        downloaded() ? 'Sin conexión' : undefined,
      ].filter((part): part is string => part !== undefined);
      return parts.length > 0 ? parts.join(' · ') : null;
    },
    openFilters: async () => {
      const chosen = await overlay.sheet(FiltersSheet, {
        kind: kind(),
        labelId: labelId(),
        downloaded: downloaded(),
        downloadedCount: documents().filter(isDownloaded).length,
        kinds: kinds(),
        labels: review.labels.labels(),
      });
      if (chosen) {
        setKind(chosen.kind);
        setLabelId(chosen.labelId);
        setDownloaded(chosen.downloaded);
      }
    },
    clearFilter: () => {
      setQuery('');
      setKind(null);
      setLabelId(null);
      setDownloaded(false);
    },
    clearFilters: () => {
      setKind(null);
      setLabelId(null);
      setDownloaded(false);
    },
    archived,
    /** Los admins pueden además subir un archivo; el resto, solo crear desde cero. */
    openUpload: () =>
      void (isAdmin()
        ? overlay.sheet(UploadSheet, { target: {} })
        : overlay.sheet(DocumentFormSheet, {})),
  };
}
