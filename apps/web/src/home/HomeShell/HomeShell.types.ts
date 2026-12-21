import type { JSX } from 'solid-js';
import type { HomeTab } from '@/shared/router/router';

export type HomeShellProps = {
  /** Nombre del espacio: va en la barra y de título. */
  name: string;
  tab: HomeTab;
  /** Hay presentaciones: el tab aparece. */
  /** Si el tab de eventos se muestra. */
  showEvents?: boolean;
  hasDecks: boolean;
  /** Muestra el tab de presentaciones aunque no haya ninguna (admins, que pueden crear). */
  alwaysShowDecks: boolean;
  /** Se perdió la conexión: se avisa junto a la cuenta. */
  offline: boolean;
  /** Una sección bajo el título, sobre los tabs (lo fijado); ella decide si se ve. */
  pinned?: JSX.Element;
  children: JSX.Element;
};
