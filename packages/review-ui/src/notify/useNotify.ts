import { useOverlay as useUiOverlay } from '@enrique/ui';
import { notifierFor } from './notify';
import type { Notifier } from './notify.types';

/** Da avisos breves (éxito, error, info) en el snackbar de la biblioteca. */
export function useNotify(): Notifier {
  return notifierFor(useUiOverlay());
}
