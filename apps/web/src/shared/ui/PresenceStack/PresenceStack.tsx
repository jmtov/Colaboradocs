import { useOverlay } from '@colaboradocs/review-ui';
import { Show } from 'solid-js';
import type { Present } from '@/shared/presence/presence.types';
import PresenceFaces from './components/PresenceFaces/PresenceFaces';
import PresenceSheet from './components/PresenceSheet/PresenceSheet';
import type { PresenceKind } from './presence.utils';

type Props = {
  people: Present[];
  kind: PresenceKind;
  /** En la barra de un documento: la lista es solo de quienes lo están viendo. */
  documentId?: string;
};

/** Quiénes están, en una barra. Al tocar una foto, la lista completa. */
export default function PresenceStack(props: Props) {
  const overlay = useOverlay();

  return (
    <Show when={props.people.length}>
      <PresenceFaces
        people={props.people}
        kind={props.kind}
        onSelect={() =>
          void overlay.sheet(PresenceSheet, { documentId: props.documentId })
        }
      />
    </Show>
  );
}
