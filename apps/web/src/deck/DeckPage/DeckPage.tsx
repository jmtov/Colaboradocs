import { Button, useReview } from '@colaboradocs/review-ui';
import ArrowLeftIcon from 'lucide-solid/icons/arrow-left';
import ChevronDownIcon from 'lucide-solid/icons/chevron-down';
import ChevronUpIcon from 'lucide-solid/icons/chevron-up';
import FileXIcon from 'lucide-solid/icons/file-x';
import PencilIcon from 'lucide-solid/icons/pencil-line';
import { Match, Show, Switch } from 'solid-js';
import {
  DECKS_PATH,
  deckEditPath,
  navigate,
  slideFromSearch,
  withSlide,
} from '@/shared/router/router';
import LoadFailure from '@/shared/ui/LoadFailure/LoadFailure';
import PageBar from '@/shared/ui/PageBar/PageBar';
import StateCard from '@/shared/ui/StateCard/StateCard';
import StatePage from '@/shared/ui/StatePage/StatePage';
import { useBarHidden, useDeckPage } from './DeckPage.hooks';
import styles from './DeckPage.module.css';
import DeckSkeleton from './DeckSkeleton/DeckSkeleton';

type Props = { id: string; name: string };

/** Una presentación: se dibuja en un iframe aislado (solo scripts, sin acceso a la sesión). */
export default function DeckPage(props: Props) {
  const page = useDeckPage(() => props.id);
  const bar = useBarHidden();
  const review = useReview();
  const isAdmin = () => review.session()?.reviewer.isAdmin === true;

  return (
    <Switch>
      <Match when={page.deck.error && page.notFound()}>
        <StatePage>
          <StateCard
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
        {(deck) => (
          <div class={styles.page} classList={{ [styles.full]: bar.hidden() }}>
            <Show when={!bar.hidden()}>
              <PageBar
                backLabel="Volver a las presentaciones"
                backHref={DECKS_PATH}
                name={props.name}
              >
                <Show when={isAdmin()}>
                  <Button
                    icon={PencilIcon}
                    size="sm"
                    onClick={() =>
                      navigate(withSlide(deckEditPath(props.id), page.slide()))
                    }
                  >
                    Editar
                  </Button>
                </Show>
                <Button
                  icon={ChevronUpIcon}
                  size="sm"
                  aria-label="Ocultar la barra"
                  title="Ocultar la barra"
                  onClick={bar.hide}
                />
              </PageBar>
            </Show>
            <iframe
              class={styles.frame}
              title={deck.title}
              sandbox="allow-scripts"
              allow="fullscreen"
              srcdoc={deck.html}
              ref={page.setFrame}
              onLoad={() => page.goTo(slideFromSearch(window.location.search))}
            />
            <Show when={bar.hidden()}>
              <div class={styles.reveal}>
                <Button
                  icon={ChevronDownIcon}
                  size="sm"
                  aria-label="Mostrar la barra"
                  title="Mostrar la barra"
                  onClick={bar.show}
                />
              </div>
            </Show>
          </div>
        )}
      </Match>
      <Match when={page.deck.loading}>
        <DeckSkeleton />
      </Match>
    </Switch>
  );
}
