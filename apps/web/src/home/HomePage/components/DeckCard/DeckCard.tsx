import type { DeckListItem } from '@colaboradocs/deck-core';
import { deckPath } from '@/shared/router/router';
import { timeAgo } from '../../time.utils';
import Card from '../Card/Card';
import DeckMenu from '../DeckMenu/DeckMenu';

type Props = {
  deck: DeckListItem;
  /** Los admins llevan el menú de la esquina y ven si hay un borrador sin publicar. */
  isAdmin: boolean;
  /** Tras archivar la presentación: volver a pedir la lista. */
  onChange: () => void;
};

/** La tarjeta de una presentación: la de la home y la de la página de una etiqueta. */
export default function DeckCard(props: Props) {
  return (
    <Card
      href={deckPath(props.deck.id)}
      meta={`${props.deck.slides} ${props.deck.slides === 1 ? 'slide' : 'slides'}${
        props.isAdmin && props.deck.hasDraft ? ' · borrador sin publicar' : ''
      }`}
      title={props.deck.title}
      labels={props.deck.labels}
      time={timeAgo(props.deck.updatedAt)}
      menu={
        props.isAdmin ? (
          <DeckMenu
            id={props.deck.id}
            title={props.deck.title}
            labels={props.deck.labels}
            onChange={props.onChange}
          />
        ) : undefined
      }
    />
  );
}
