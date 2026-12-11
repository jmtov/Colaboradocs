import type { TaskStatus } from '@colaboradocs/review-core';
import { openAfterMenuCloses, toggleMenuBelow } from '@colaboradocs/review-ui';
import { createSignal } from 'solid-js';
import type { PriorityMove } from '@/task/task.order.utils';

type Actions = {
  onEdit?: () => void;
  onAssignMe?: () => void;
  onReassign?: () => void;
  onBlock?: () => void;
  onDelete?: () => void;
  onSetStatus?: (status: TaskStatus) => void;
  priority?: { onMove: (move: PriorityMove) => void };
};

/** Estado del menú de una tarea. Las refs las asigna el .tsx. */
export function useTaskMenu(actions: () => Actions) {
  const refs = {} as { trigger: HTMLButtonElement; menu: HTMLDivElement };
  const [open, setOpen] = createSignal(false);
  const [confirming, setConfirming] = createSignal(false);
  // El submenú «Cambiar estado»: se ve en el mismo panel, en lugar de las acciones.
  const [choosingStatus, setChoosingStatus] = createSignal(false);
  // Ídem «Prioridad».
  const [choosingPriority, setChoosingPriority] = createSignal(false);

  function toggle() {
    toggleMenuBelow(refs.trigger, refs.menu);
  }

  function onToggle(event: ToggleEvent) {
    setOpen(event.newState === 'open');
    if (event.newState === 'closed') {
      setConfirming(false);
      setChoosingStatus(false);
      setChoosingPriority(false);
    }
  }

  function edit() {
    const onEdit = actions().onEdit;
    if (onEdit) openAfterMenuCloses(refs.menu, onEdit);
  }

  /** Cambia el estado con el menú ya cerrado; no abre ningún diálogo, así que no hace falta esperar. */
  function setStatus(status: TaskStatus) {
    refs.menu.hidePopover();
    actions().onSetStatus?.(status);
  }

  function assignMe() {
    refs.menu.hidePopover();
    actions().onAssignMe?.();
  }

  function reassign() {
    const onReassign = actions().onReassign;
    if (onReassign) openAfterMenuCloses(refs.menu, onReassign);
  }

  function block() {
    const onBlock = actions().onBlock;
    if (onBlock) openAfterMenuCloses(refs.menu, onBlock);
  }

  /** Cambia su lugar en la lista y cierra el menú (no abre ningún diálogo). */
  function move(move: PriorityMove) {
    refs.menu.hidePopover();
    actions().priority?.onMove(move);
  }

  function remove() {
    refs.menu.hidePopover();
    actions().onDelete?.();
  }

  return {
    refs,
    open,
    confirming,
    choosingStatus,
    choosingPriority,
    openPriority: () => setChoosingPriority(true),
    closePriority: () => setChoosingPriority(false),
    openStatus: () => setChoosingStatus(true),
    closeStatus: () => setChoosingStatus(false),
    toggle,
    onToggle,
    edit,
    setStatus,
    assignMe,
    reassign,
    block,
    move,
    remove,
    askRemove: () => setConfirming(true),
    cancelRemove: () => setConfirming(false),
  };
}
