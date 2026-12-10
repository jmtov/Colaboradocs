import type { ReviewApi } from '../api/review.api';

/**
 * Las imágenes adjuntas de los documentos como direcciones `blob:` (pedirlas exige sesión, así que no
 * van directo en un `<img src>`). Una imagen nunca cambia (otra imagen es otro id), así que se pide una
 * sola vez y se comparte entre la página y el editor. `clear` las suelta al salir.
 */
export function createImagesStore(api: ReviewApi) {
  const urls = new Map<string, Promise<string>>();

  /** La dirección `blob:` de una imagen (`/api/images/<id>`); falla si no existe o no hay sesión. */
  function urlFor(src: string): Promise<string> {
    let found = urls.get(src);
    if (!found) {
      found = api.fetchImage(src).then((blob) => URL.createObjectURL(blob));
      // Un fallo no se guarda: la próxima vez se reintenta.
      found.catch(() => urls.delete(src));
      urls.set(src, found);
    }
    return found;
  }

  /** Sube una imagen (ya reducida) y devuelve su `src` para el documento. */
  async function upload(image: Blob): Promise<string> {
    const { src } = await api.uploadImage(image);
    urls.set(src, Promise.resolve(URL.createObjectURL(image)));
    return src;
  }

  function clear() {
    for (const url of urls.values()) void url.then(URL.revokeObjectURL);
    urls.clear();
  }

  return { urlFor, upload, clear };
}

export type ImagesStore = ReturnType<typeof createImagesStore>;
