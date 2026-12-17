import type { PersonRef } from '@colaboradocs/review-core';
import type { JSX } from 'solid-js';
import OverlayProvider from '../overlay/OverlayProvider';
import type { SheetLayerProps } from '../overlay/overlay.types';
import { discoverLegacyPrefixes } from '../session/session.utils';
import SnackbarProvider from '../snackbar/SnackbarProvider';
import { createSnackbarStore } from '../snackbar/snackbar.store';
import { createReviewStore } from '../store/createReviewStore';
import type { PersonAvatarRender, RoleField } from '../store/role.utils';
import { ReviewContext } from './review.context';

type Props = {
  /**
   * Documento abierto, o nada en la home. La sesión es del espacio entero:
   * cambiar de documento no vuelve a pedir el PIN.
   */
  documentId?: string;
  /** Cómo se llama y se muestra el rol de cada persona. Por defecto «Rol», tal cual. */
  roleField?: RoleField;
  /**
   * La hoja que se abre al tocar a una persona (la pone la app). Sin ella, el comentario muestra una
   * tarjeta simple en línea.
   */
  personSheet?: (
    props: SheetLayerProps<undefined> & { person: PersonRef },
  ) => JSX.Element;
  /** La foto junto a cada comentario (la pone la app). Sin ella, solo el nombre. */
  personAvatar?: PersonAvatarRender;
  children: JSX.Element;
};

function browserStorage(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export default function ReviewProvider(props: Props) {
  const storage = browserStorage();
  const snackbar = createSnackbarStore();
  const store = createReviewStore({
    documentId: () => props.documentId ?? null,
    storage,
    // Sesiones de cuando eran por documento: se adoptan una vez.
    legacyPrefixes: discoverLegacyPrefixes(storage, 'review'),
    roleField: () => props.roleField,
    personSheet: () => props.personSheet,
    personAvatar: () => props.personAvatar,
    notify: (message, tone) => snackbar.show(message, { tone }),
  });
  store.start();
  return (
    <ReviewContext.Provider value={store}>
      {/* Fuera de las hojas: así también ellas pueden dar avisos. */}
      <SnackbarProvider store={snackbar}>
        <OverlayProvider>{props.children}</OverlayProvider>
      </SnackbarProvider>
    </ReviewContext.Provider>
  );
}
