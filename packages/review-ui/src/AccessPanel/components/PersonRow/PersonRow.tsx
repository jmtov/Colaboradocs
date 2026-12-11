import type { ManagedReviewer } from '@colaboradocs/review-core';
import { Show } from 'solid-js';
import ActionMenu from '../../../ActionMenu/ActionMenu';
import type { PersonAvatarOf, PersonSheet } from '../../AccessPanel.types';
import { usePersonRow } from './PersonRow.hooks';
import styles from './PersonRow.module.css';

type Props = {
  person: ManagedReviewer;
  isMe: boolean;
  PersonSheet: PersonSheet;
  avatarOf?: PersonAvatarOf;
};

export default function PersonRow(props: Props) {
  const row = usePersonRow(
    () => props.person,
    () => props.PersonSheet,
  );

  return (
    <li class={styles.row}>
      <Show when={props.avatarOf}>
        {(avatarOf) => avatarOf()(props.person)}
      </Show>
      <div class={styles.who}>
        <span class={styles.name}>
          {props.person.name}
          <Show when={props.isMe}>
            <span class={styles.tag}>Tú</span>
          </Show>
        </span>
        <span class={styles.detail}>
          <Show
            when={row.role()}
            fallback={
              <span class={styles.missing}>
                Sin {row.roleLabel().toLowerCase()}
              </span>
            }
          >
            <span class={styles.role}>{row.role()}</span>
          </Show>
          <span class={styles.meta}>
            {props.person.devices}/{props.person.maxDevices} dispositivos
          </span>
        </span>
      </div>
      <label
        class={styles.switch}
        classList={{ [styles.disabled]: props.person.locked }}
        title={
          props.person.locked
            ? 'No puedes cambiar el acceso de esta persona.'
            : undefined
        }
      >
        <input
          type="checkbox"
          checked={props.person.isAdmin}
          disabled={props.person.locked || row.busy()}
          onChange={(event) =>
            void row.toggleAdmin(event.currentTarget.checked)
          }
        />
        Admin
      </label>
      <ActionMenu
        label={`Acciones para ${props.person.name}`}
        items={row.menuItems()}
        note={row.lockedNote(props.isMe)}
      />
    </li>
  );
}
