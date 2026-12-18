import { Avatar, Button } from '@enrique/ui';
import { For, type JSX, Show } from 'solid-js';
import type { Present } from '@/shared/presence/presence.types';
import { MAX_AVATARS } from '../../PresenceStack.constants';
import { type PresenceKind, presenceText } from '../../presence.utils';
import styles from './PresenceFaces.module.css';

type Props = {
  people: Present[];
  kind: PresenceKind;
  /**
   * Con esto cada foto es un botón con su tooltip, del tamaño de los de la barra. Sin esto son
   * pequeñas y no se tocan (dentro de un enlace).
   */
  onSelect?: () => void;
};

/** Las fotos montadas; las que no caben se cuentan, y su tooltip los nombra a todos. */
export default function PresenceFaces(props: Props) {
  const extra = () => props.people.length - MAX_AVATARS;
  const everyone = () =>
    presenceText(
      props.people.map((person) => person.name),
      props.kind,
    );

  const item = (label: () => string, face: () => JSX.Element) => (
    <Show
      when={props.onSelect}
      fallback={
        <span
          class={styles.item}
          role="img"
          aria-label={label()}
          title={label()}
        >
          {face()}
        </span>
      }
    >
      {(select) => (
        <Button
          variant="ghost"
          size="sm"
          class={styles.item}
          icon={face}
          label={label()}
          // Sin la sombra ni el salto de los botones: montadas, se ve como un borde suelto.
          data-flat
          aria-haspopup="dialog"
          onClick={() => select()()}
        />
      )}
    </Show>
  );

  return (
    <span
      class={styles.faces}
      data-size={props.onSelect ? 'control' : 'inline'}
    >
      <For each={props.people.slice(0, MAX_AVATARS)}>
        {(person) =>
          item(
            () => presenceText([person.name], props.kind),
            () => (
              <Avatar
                name={person.name}
                src={person.photo}
                size="xs"
                class={styles.face}
              />
            ),
          )
        }
      </For>
      <Show when={extra() > 0}>
        {item(everyone, () => (
          <span class={styles.extra}>+{extra()}</span>
        ))}
      </Show>
    </span>
  );
}
