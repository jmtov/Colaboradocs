import { TASK_STATUSES } from '@colaboradocs/review-core';
import type { SelectItem } from '@/shared/ui/SelectSheet/SelectSheet.types';
import {
  TASK_STATUS_ICONS,
  TASK_STATUS_LABELS,
  TASK_STATUS_TONES,
} from './task.constants';

/** Los tres estados como elementos de la hoja de selección, cada uno con su ícono y su tono. */
export function statusItems(): SelectItem[] {
  return TASK_STATUSES.map((status) => ({
    id: status,
    title: TASK_STATUS_LABELS[status],
    icon: TASK_STATUS_ICONS[status],
    tone: TASK_STATUS_TONES[status],
  }));
}
