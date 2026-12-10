import type { JSX } from 'solid-js';
import type { HomeTab } from '@/shared/router/router';

export type HomeShellProps = {
  /** Nombre del espacio: va en la barra y de título. */
  name: string;
  tab: HomeTab;
  /** Hay presentaciones: el tab aparece. */
  hasDecks: boolean;
  /** Muestra el tab de presentaciones aunque no haya ninguna (admins, que pueden crear). */
  alwaysShowDecks: boolean;
  /** Se perdió la conexión: se avisa junto a la cuenta. */
  offline: boolean;
  /** Algo bajo los tabs, a ancho completo (las subpestañas de un tab). */
  sub?: JSX.Element;
  children: JSX.Element;
};
