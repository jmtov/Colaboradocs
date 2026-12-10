import type { TaskStatus } from '@colaboradocs/review-core';
import { useOverlay } from '@colaboradocs/review-ui';
import { createSignal } from 'solid-js';
import type { TaskGrouping, TaskLayout } from '../../TasksTab.types';
import ColumnOrderSheet from '../ColumnOrderSheet/ColumnOrderSheet';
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
    documentIds,
    setDocumentIds,
    /** Los documentos como elementos de la hoja de selección, con cuántas tareas tiene cada uno. */
    documentItems: () =>
      props.documents.map((item) => ({
        id: item.id,
        title: item.title,
        tag: String(item.count),
      })),
    labelId,
    status,
    grouping,
    layout,
    setLayout: (ids: string[]) => setLayout((ids[0] ?? 'list') as TaskLayout),
    setLabelId: (ids: string[]) => setLabelId(ids[0] ?? null),
    setStatus: (ids: string[]) =>
      setStatus((ids[0] ?? null) as TaskStatus | null),
    setGrouping: (ids: string[]) =>
      setGrouping((ids[0] ?? 'date') as TaskGrouping),
    statusOrder,
    pickOrder: async () => {
      const result = await overlay.sheet(ColumnOrderSheet, {
        order: statusOrder(),
      });
      if (result) setStatusOrder(result);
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
