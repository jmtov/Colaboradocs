import { useReview } from '@colaboradocs/review-ui';
import { EmptyState, useOverlay } from '@enrique/ui';
import ArrowLeftIcon from 'lucide-solid/icons/arrow-left';
import FileXIcon from 'lucide-solid/icons/file-x';
import { Match, Switch } from 'solid-js';
import { useResourceAccess } from '@/access/hooks/resourceAccess.hooks';
import ShareSheet from '@/deck/components/ShareSheet/ShareSheet';
import DeckStageSkeleton from '@/deck/DeckStage/DeckStageSkeleton';
import {
  DECKS_PATH,
  deckEditPath,
  navigate,
  withSlide,
} from '@/shared/router/router';
import LoadFailure from '@/shared/ui/LoadFailure/LoadFailure';
import StatePage from '@/shared/ui/StatePage/StatePage';
import { useDeckPage } from './DeckPage.hooks';
import DeckViewer from './DeckViewer/DeckViewer';

type Props = { id: string };

/** Una presentación: el deck a pantalla completa, con la barra flotando encima (`DeckViewer`). */
export default function DeckPage(props: Props) {
  const page = useDeckPage(() => props.id);
  const review = useReview();
  const overlay = useOverlay();
  const editors = useResourceAccess('deck', () => props.id);
  const canEdit = () =>
    review.session()?.reviewer.isAdmin === true ||
    editors.access()?.canEdit === true;

  return (
    <Switch>
      <Match when={page.deck.error && page.notFound()}>
        <StatePage>
          <EmptyState
            icon={FileXIcon}
            title="No encontramos esa presentación"
            action={{
              label: 'Ver las presentaciones',
              icon: ArrowLeftIcon,
              href: DECKS_PATH,
              onClick: () => navigate(DECKS_PATH),
            }}
          />
        </StatePage>
      </Match>
      <Match when={page.deck.error}>
        <StatePage>
          <LoadFailure
            subject="la presentación"
            onRetry={() => void page.refetch()}
          />
        </StatePage>
      </Match>
      <Match when={page.deck()} keyed>
        {(loaded) => (
          <DeckViewer
            deck={loaded.deck}
            theme={loaded.theme}
            files={loaded.files}
            canEdit={canEdit()}
            onEdit={(slide) =>
              navigate(withSlide(deckEditPath(props.id), slide))
            }
            onShare={
              canEdit() && !review.session()?.reviewer.isAgent
                ? () => void overlay.sheet(ShareSheet, { id: props.id })
                : undefined
            }
          />
        )}
      </Match>
      <Match when={page.deck.loading}>
        <DeckStageSkeleton label="Cargando la presentación" />
      </Match>
    </Switch>
  );
}
