/** Qué tan importante es el aviso: los errores duran más. */
export type NoticeTone = 'info' | 'success' | 'error';

export type NoticeOptions = {
  tone?: NoticeTone;
  /** Cuánto se queda en pantalla; por defecto, según el tono. */
  durationMs?: number;
  /** Con acción, tocar el aviso la hace y lo cierra. */
  onClick?: () => void;
};

export interface Notifier {
  /** Muestra un aviso breve. Repetir el mismo texto y tono lo renueva, no lo duplica. */
  show: (message: string, options?: NoticeOptions) => void;
  success: (message: string) => void;
  error: (message: string) => void;
}
