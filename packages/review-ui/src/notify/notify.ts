// Avisos breves sobre el snackbar de @enrique/ui: sin repetidos y con tope.
import type { OverlayApi, SnackbarHandle } from '@enrique/ui';
import { MAX_NOTICES, NOTICE_MS } from './notify.constants';
import type { NoticeTone, Notifier } from './notify.types';

type Entry = { handle: SnackbarHandle; timer: ReturnType<typeof setTimeout> };

const SNACKBAR_TONE = {
  info: 'default',
  success: 'success',
  error: 'danger',
} as const;

export function createNotifier(
  overlay: Pick<OverlayApi, 'snackbar'>,
): Notifier {
  // Avisos a la vista, del más viejo al más nuevo (el Map conserva el orden de alta).
  const live = new Map<string, Entry>();

  function forget(key: string) {
    const entry = live.get(key);
    if (!entry) return;
    clearTimeout(entry.timer);
    live.delete(key);
  }

  // La biblioteca no avisa cuando un aviso se cierra solo: se olvida aquí a la misma hora.
  function track(key: string, entry: Omit<Entry, 'timer'>, ms: number) {
    live.set(key, {
      ...entry,
      timer: setTimeout(() => live.delete(key), ms),
    });
  }

  const show: Notifier['show'] = (message, options = {}) => {
    const tone: NoticeTone = options.tone ?? 'info';
    const durationMs = options.durationMs ?? NOTICE_MS[tone];
    const key = `${tone}\u0000${message}`;

    const repeated = live.get(key);
    if (repeated) {
      // Mismo aviso otra vez: se renueva su tiempo en vez de apilarlo.
      clearTimeout(repeated.timer);
      repeated.handle.update({ durationMs });
      track(key, repeated, durationMs);
      return;
    }

    const handle = overlay.snackbar({
      message,
      tone: SNACKBAR_TONE[tone],
      durationMs,
      onDismiss: () => forget(key),
      onClick: options.onClick
        ? () => {
            forget(key);
            options.onClick?.();
          }
        : undefined,
    });
    track(key, { handle }, durationMs);

    while (live.size > MAX_NOTICES) {
      const [oldest] = live.keys();
      live.get(oldest)?.handle.close();
      forget(oldest);
    }
  };

  return {
    show,
    success: (message) => show(message, { tone: 'success' }),
    error: (message) => show(message, { tone: 'error' }),
  };
}

// Un notificador por overlay: así todos los avisos de la app comparten el tope y los repetidos.
const notifiers = new WeakMap<object, Notifier>();

export function notifierFor(overlay: OverlayApi): Notifier {
  let notifier = notifiers.get(overlay);
  if (!notifier) {
    notifier = createNotifier(overlay);
    notifiers.set(overlay, notifier);
  }
  return notifier;
}
