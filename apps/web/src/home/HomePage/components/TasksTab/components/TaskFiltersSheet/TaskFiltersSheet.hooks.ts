import type { TaskStatus } from '@colaboradocs/review-core';
import { useOverlay } from '@colaboradocs/review-ui';
import { createSignal } from 'solid-js';
import type { TaskGrouping, TaskLayout } from '../../TasksTab.types';
import ColumnOrderSheet from '../ColumnOrderSheet/ColumnOrderSheet';
import DocumentPickerSheet from '../DocumentPickerSheet/DocumentPickerSheet';
import type { TaskFiltersSheetProps } from './TaskFiltersSheet.types';

/** Lo elegido en la hoja (parte de lo que ya estaba aplicado) y cómo terminarla. */
export function useTaskFiltersSheet(props: TaskFiltersSheetProps) {
  const overlay = useOverlay();
  const [documentIds, setDocumentIds] = createSignal(props.current.documentIds);
  const [labelId, setLabelId] = createSignal(props.current.labelId);
  const [status, setStatus] = createSignal(props.current.status);
  const [grouping, setGrouping] = createSignal(props.current.grouping);
  const [layout, setLayout] = createSignal(props.current.layout);
  const [statusOrder, setStatusOrder] = createSignal(props.current.statusOrder);

  return {
    /** Lo que dice la fila: «Todos», el título del documento o «3 documentos». */
    summary: () => {
      const chosen = documentIds();
      if (chosen.length === 0) return 'Todos';
      if (chosen.length > 1) return `${chosen.length} documentos`;
      return (
        props.documents.find((item) => item.id === chosen[0])?.title ??
        '1 documento'
      );
    },
    labelId,
    status,
    documentCount: () => documentIds().length,
    grouping,
    layout,
    setLayout: (value: string | null) =>
      setLayout((value ?? 'list') as TaskLayout),
    setLabelId,
    setStatus: (value: string | null) => setStatus(value as TaskStatus | null),
    setGrouping: (value: string | null) =>
      setGrouping((value ?? 'date') as TaskGrouping),
    statusOrder,
    pickOrder: async () => {
      const result = await overlay.sheet(ColumnOrderSheet, {
        order: statusOrder(),
      });
      if (result) setStatusOrder(result);
    },
    pickDocuments: async () => {
      const result = await overlay.sheet(DocumentPickerSheet, {
        documents: props.documents,
        selected: documentIds(),
      });
      if (result) setDocumentIds(result);
    },
    apply: () =>
      props.close({
        documentIds: documentIds(),
        labelId: labelId(),
        status: status(),
        grouping: grouping(),
        layout: layout(),
        statusOrder: statusOrder(),
      }),
    // Agrupar no es un filtro: «Quitar filtros» lo deja como está.
    clear: () =>
      props.close({
        documentIds: [],
        labelId: null,
        status: null,
        grouping: grouping(),
        layout: layout(),
        statusOrder: statusOrder(),
      }),
  };
}
