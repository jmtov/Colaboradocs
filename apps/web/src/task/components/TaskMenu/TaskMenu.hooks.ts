import type { TaskStatus } from '@colaboradocs/review-core';
import { openAfterMenuCloses, toggleMenuBelow } from '@colaboradocs/review-ui';
import { createSignal } from 'solid-js';

type Actions = {
  onEdit?: () => void;
  onAssignMe?: () => void;
  onReassign?: () => void;
  onDelete?: () => void;
  onSetStatus?: (status: TaskStatus) => void;
};

/** Estado del menú de una tarea. Las refs las asigna el .tsx. */
export function useTaskMenu(actions: () => Actions) {
  const refs = {} as { trigger: HTMLButtonElement; menu: HTMLDivElement };
  const [open, setOpen] = createSignal(false);
  const [confirming, setConfirming] = createSignal(false);
  // El submenú «Cambiar estado»: se ve en el mismo panel, en lugar de las acciones.
  const [choosingStatus, setChoosingStatus] = createSignal(false);

  function toggle() {
    toggleMenuBelow(refs.trigger, refs.menu);
  }

  function onToggle(event: ToggleEvent) {
    setOpen(event.newState === 'open');
    if (event.newState === 'closed') {
      setConfirming(false);
      setChoosingStatus(false);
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

  function remove() {
    refs.menu.hidePopover();
    actions().onDelete?.();
  }

  return {
    refs,
    open,
    confirming,
    choosingStatus,
    openStatus: () => setChoosingStatus(true),
    closeStatus: () => setChoosingStatus(false),
    toggle,
    onToggle,
    edit,
    setStatus,
    assignMe,
    reassign,
    remove,
    askRemove: () => setConfirming(true),
    cancelRemove: () => setConfirming(false),
  };
}
