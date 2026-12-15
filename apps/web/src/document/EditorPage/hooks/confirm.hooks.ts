import { useOverlay } from '@enrique/ui';

/** Pregunta en un diálogo de confirmación; devuelve si se aceptó. */
export function useConfirm() {
  const overlay = useOverlay();
  return function confirm(
    title: string,
    message: string,
    confirmLabel: string,
    danger = false,
  ): Promise<boolean> {
    return overlay.confirm({
      title,
      message,
      confirmLabel,
      tone: danger ? 'danger' : 'default',
    });
  };
}

export type Confirm = ReturnType<typeof useConfirm>;
