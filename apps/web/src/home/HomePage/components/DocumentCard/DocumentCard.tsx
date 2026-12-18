import type { DocumentListItem } from '@colaboradocs/review-core';
import { documentDate, kindLabel } from '@colaboradocs/review-core';
import { useReview } from '@colaboradocs/review-ui';
import CheckIcon from 'lucide-solid/icons/check';
import CloudDownloadIcon from 'lucide-solid/icons/cloud-download';
import MessageSquareIcon from 'lucide-solid/icons/message-square';
import { Show } from 'solid-js';
import { usePresence } from '@/shared/presence/presence.hooks';
import { documentPath } from '@/shared/router/router';
import PresenceFaces from '@/shared/ui/PresenceStack/components/PresenceFaces/PresenceFaces';
import { timeAgo } from '../../time.utils';
import Card from '../Card/Card';
import CardStat from '../CardStat/CardStat';
import DocumentMenu from '../DocumentMenu/DocumentMenu';
import PeopleLine from '../PeopleLine/PeopleLine';

type Props = {
  document: DocumentListItem;
  /** Todas las personas llevan el menú de la esquina (fijar); los admins, además, etiquetas, archivar…. */
  isAdmin: boolean;
};

/** La tarjeta de un documento: la de la home y la de la página de una etiqueta. */
export default function DocumentCard(props: Props) {
  const review = useReview();
  const presence = usePresence();
  const here = () => presence.inDocument(props.document.id);
  return (
    <Card
      href={documentPath(props.document.id)}
      meta={`${kindLabel(props.document)} · ${documentDate(props.document)}`}
      title={props.document.title}
      description={props.document.description}
      labels={props.document.labels}
      menu={
        <DocumentMenu
          id={props.document.id}
          title={props.document.title}
          labels={props.document.labels}
          isAdmin={props.isAdmin}
        />
      }
      footer={
        <>
          <CardStat
            icon={MessageSquareIcon}
            count={props.document.openThreads}
            label={
              props.document.openThreads === 1
                ? '1 hilo abierto'
                : `${props.document.openThreads} hilos abiertos`
            }
            highlight={props.document.openThreads > 0}
          />
          <CardStat
            icon={CheckIcon}
            count={props.document.approvals}
            label={
              props.document.approvals === 1
                ? '1 aprobación'
                : `${props.document.approvals} aprobaciones`
            }
          />
          <Show when={review.downloads.has('document', props.document.id)}>
            <CardStat
              icon={CloudDownloadIcon}
              label="Disponible sin conexión"
            />
          </Show>
        </>
      }
      present={
        <Show when={here().length}>
          <PresenceFaces people={here()} kind="document" />
        </Show>
      }
      time={
        props.document.lastActivityAt
          ? timeAgo(props.document.lastActivityAt)
          : 'Sin actividad'
      }
    >
      <Show when={props.document.owner}>
        {(people) => <PeopleLine label="Responsable" people={people()} />}
      </Show>
      <Show when={props.document.attendees}>
        {(people) => <PeopleLine label="Participantes" people={people()} />}
      </Show>
    </Card>
  );
}
