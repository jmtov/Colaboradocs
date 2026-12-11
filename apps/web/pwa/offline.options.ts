import type { ServiceWorkerOptions } from '@enrique/offline-kit/build';

/**
 * Cómo se guarda la página para abrirla sin red (service worker de `offline-kit`).
 * - `hashed`: los archivos con huella de Vite; una versión vieja puede seguir pidiendo sus chunks.
 * - `bypass`: el API siempre va a la red.
 * - `exclude`: `/documentos/` se sirve sin PIN y es de cada nodo; no se descarga por adelantado.
 *   Las rutas se comparan **sin** barra inicial (relativas a la carpeta del build).
 */
export const OFFLINE_OPTIONS: Omit<ServiceWorkerOptions, 'root'> = {
  prefix: 'colaboradocs',
  navigation: 'spa',
  hashed: ['/assets/'],
  bypass: ['/api/'],
  exclude: [/^documentos\//],
};
