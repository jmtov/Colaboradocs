import type { Signup } from '@colaboradocs/review-core';
import { Button, Row } from '@enrique/ui';
import CheckIcon from 'lucide-solid/icons/check';
import XIcon from 'lucide-solid/icons/x';
import { For, Show } from 'solid-js';
import styles from './SignupRow.module.css';

type Props = {
  signup: Signup;
  /** Sin `personId`, como persona nueva. */
  onApprove: (personId?: string) => void;
  onReject: () => void;
};

/** Una inscripción sin aprobar; si su teléfono ya está guardado, se elige quién es. */
export default function SignupRow(props: Props) {
  return (
    <li class={styles.item}>
      <Row
        title={props.signup.name}
        description={`${props.signup.phone} · ${props.signup.neighborhood}, ${props.signup.municipality}`}
      />
      <Show when={props.signup.known.length > 0}>
        <p class={styles.hint}>Ese teléfono ya está guardado.</p>
      </Show>
      <div class={styles.actions}>
        <For each={props.signup.known}>
          {(match) => (
            <Button
              size="sm"
              icon={CheckIcon}
              onClick={() => props.onApprove(match.id)}
            >
              Es {match.name}
              {match.neighborhood && ` (${match.neighborhood})`}
            </Button>
          )}
        </For>
        <Button size="sm" icon={CheckIcon} onClick={() => props.onApprove()}>
          {props.signup.known.length > 0 ? 'Es otra persona' : 'Aprobar'}
        </Button>
        <Button size="sm" icon={XIcon} onClick={props.onReject}>
          Rechazar
        </Button>
      </div>
    </li>
  );
}
