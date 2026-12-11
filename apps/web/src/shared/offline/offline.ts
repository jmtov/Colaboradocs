import { createOffline } from '@enrique/offline-kit/solid';

/** Uso sin conexión de la página: solo en la versión publicada (con `vite dev` no registra nada). */
export const offline = createOffline();
