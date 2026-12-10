import type { Accessor } from 'solid-js';

/** Qué tan importante es el aviso: los errores duran más y se anuncian como alerta. */
export type SnackbarTone = 'info' | 'success' | 'error';

export type SnackbarOptions = {
  tone?: SnackbarTone;
  /** Cuánto se queda en pantalla; por defecto, según el tono. */
  durationMs?: number;
};

export interface SnackbarApi {
  /** Muestra un aviso breve en la capa única de avisos. Repetir el mismo texto lo renueva, no lo duplica. */
  show: (message: string, options?: SnackbarOptions) => void;
  success: (message: string) => void;
  error: (message: string) => void;
}

export type SnackbarItem = {
  id: number;
  message: string;
  tone: SnackbarTone;
};

export interface SnackbarStore extends SnackbarApi {
  items: Accessor<SnackbarItem[]>;
  /** Quita uno antes de que termine su tiempo (al tocarlo). */
  dismiss: (id: number) => void;
}
