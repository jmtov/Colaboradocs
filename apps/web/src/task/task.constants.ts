import type { TaskStatus } from '@colaboradocs/review-core';
import CheckIcon from 'lucide-solid/icons/circle-check';
import DashedIcon from 'lucide-solid/icons/circle-dashed';
import PlayIcon from 'lucide-solid/icons/circle-play';
import type { Component } from 'solid-js';

/** Cómo se llama cada estado de una tarea, en singular (una fila, un selector). */
export const TASK_STATUS_LABELS: Record<TaskStatus, string> = {
  todo: 'Por hacer',
  doing: 'En curso',
  done: 'Hecha',
};

/** El ícono de cada estado: por hacer (círculo punteado), en curso (play) y hecha (visto). */
export const TASK_STATUS_ICONS: Record<
  TaskStatus,
  Component<{ class?: string }>
> = {
  todo: DashedIcon,
  doing: PlayIcon,
  done: CheckIcon,
};

/** El tono de cada estado (un color del tema, nunca un valor suelto): por hacer apagado, en curso azul, hecha verde. */
export const TASK_STATUS_TONES: Record<
  TaskStatus,
  'muted' | 'accent' | 'success'
> = { todo: 'muted', doing: 'accent', done: 'success' };
