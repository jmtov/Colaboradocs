import RefreshIcon from 'lucide-solid/icons/rotate-cw';
import UserPlusIcon from 'lucide-solid/icons/user-plus';
import { type Component, For, type JSX, Show } from 'solid-js';
import { Dynamic } from 'solid-js/web';
import Button from '../Button/Button';
import { useAccessPanel } from './AccessPanel.hooks';
import styles from './AccessPanel.module.css';
import type { PersonAvatarOf, PersonSheet } from './AccessPanel.types';
import PersonRow from './components/PersonRow/PersonRow';

/** La barra de la lista (buscador y botones): la pone quien usa el panel, para que se vea como la del resto de la app. Los hijos son los botones de acción. */
export type AccessToolbar = Component<{
  query: string;
  onQuery: (query: string) => void;
  summary: string | null;
  children: JSX.Element;
}>;

type Props = {
  /** La hoja de «Editar» de cada persona. */
  PersonSheet: PersonSheet;
  /** La imagen de cada persona. */
  avatarOf?: PersonAvatarOf;
  /** Sin esto, solo se ve el botón de agregar (sin buscador). */
  Toolbar?: AccessToolbar;
};

/** Accesos (solo admins): quién puede entrar, con qué nivel, y su PIN. Es contenido: la página lo enmarca. */
export default function AccessPanel(props: Props) {
  const panel = useAccessPanel(() => props.PersonSheet);

  const add = (
    <Button
      icon={UserPlusIcon}
      class={styles.add}
      onClick={() => void panel.openAdd()}
    >
      Agregar persona
    </Button>
  );

  return (
    <div class={styles.content}>
      <Show when={props.Toolbar} fallback={add}>
        {(Toolbar) => (
          <Dynamic
            component={Toolbar()}
            query={panel.query()}
            onQuery={panel.setQuery}
            summary={panel.summary()}
          >
            {add}
          </Dynamic>
        )}
      </Show>
      <Show when={panel.status() === 'loading'}>
        <p class={styles.state}>Cargando…</p>
      </Show>
      <Show when={panel.status() === 'error'}>
        <p class={styles.state}>
          No se pudo cargar la lista.{' '}
          <Button icon={RefreshIcon} onClick={() => panel.reload()}>
            Reintentar
          </Button>
        </p>
      </Show>
      <ul class={styles.list}>
        <For
          each={panel.visible()}
          fallback={
            <Show when={panel.status() === 'ready' && panel.query().trim()}>
              <li class={styles.state}>Ninguna persona coincide.</li>
            </Show>
          }
        >
          {(person) => (
            <PersonRow
              person={person}
              isMe={person.id === panel.myId()}
              PersonSheet={props.PersonSheet}
              avatarOf={props.avatarOf}
            />
          )}
        </For>
      </ul>
    </div>
  );
}
