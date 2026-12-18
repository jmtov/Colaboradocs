import { Show } from 'solid-js';
import { usePresence } from '@/shared/presence/presence.hooks';
import ActionIsland from '@/shared/ui/ActionIsland/ActionIsland';
import PresenceStack from '@/shared/ui/PresenceStack/PresenceStack';
import styles from './PresenceDock.module.css';

/** Quiénes están, flotando abajo a la derecha: en un documento, quienes lo ven; sin él, los conectados. */
export default function PresenceDock(props: { documentId?: string }) {
  const presence = usePresence();
  const people = () =>
    props.documentId
      ? presence.inDocument(props.documentId)
      : presence.everyone();

  return (
    <Show when={people().length}>
      <div class={styles.dock}>
        <ActionIsland>
          <PresenceStack
            kind={props.documentId ? 'document' : 'online'}
            documentId={props.documentId}
            people={people()}
          />
        </ActionIsland>
      </div>
    </Show>
  );
}
