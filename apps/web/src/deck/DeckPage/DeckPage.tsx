import { useReview } from '@colaboradocs/review-ui';
import { Button, EmptyState, Menu } from '@enrique/ui';
import ArrowLeftIcon from 'lucide-solid/icons/arrow-left';
import ChevronDownIcon from 'lucide-solid/icons/chevron-down';
import ChevronUpIcon from 'lucide-solid/icons/chevron-up';
import FileXIcon from 'lucide-solid/icons/file-x';
import PencilIcon from 'lucide-solid/icons/pencil-line';
import { createEffect, Match, Show, Switch } from 'solid-js';
import {
  DECKS_PATH,
  deckEditPath,
  navigate,
  slideFromSearch,
  withSlide,
} from '@/shared/router/router';
import IslandBar from '@/shared/ui/IslandBar/IslandBar';
import LoadFailure from '@/shared/ui/LoadFailure/LoadFailure';
import PrimaryAction from '@/shared/ui/PrimaryAction/PrimaryAction';
import StatePage from '@/shared/ui/StatePage/StatePage';
import { useBarHidden, useDeckPage } from './DeckPage.hooks';
import styles from './DeckPage.module.css';
import DeckSkeleton from './DeckSkeleton/DeckSkeleton';

type Props = { id: string };

/** Una presentación: se dibuja en un iframe aislado (solo scripts, sin acceso a la sesión). */
export default function DeckPage(props: Props) {
  const page = useDeckPage(() => props.id);
  const bar = useBarHidden();
  const review = useReview();
  // Mostrar u ocultar la barra cambia qué área segura le toca a la slide.
  createEffect(() => page.sendInsets(bar.hidden()));
  const isAdmin = () => review.session()?.reviewer.isAdmin === true;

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
        {(deck) => (
          <div class={styles.page} classList={{ [styles.full]: bar.hidden() }}>
            <Show when={!bar.hidden()}>
              <IslandBar
                back={{
                  label: 'Volver a las presentaciones',
                  href: DECKS_PATH,
                }}
                title={<span class={styles.barTitle}>{deck.title}</span>}
                actions={
                  <>
                    <Show when={isAdmin()}>
                      <PrimaryAction
                        icon={PencilIcon}
                        text="Editar"
                        label="Editar la presentación"
                        onClick={() =>
                          navigate(
                            withSlide(deckEditPath(props.id), page.slide()),
                          )
                        }
                      />
                    </Show>
                    <Menu
                      label="Más opciones de la presentación"
                      items={[
                        {
                          icon: ChevronUpIcon,
                          label: 'Ocultar la barra',
                          onSelect: bar.hide,
                        },
                      ]}
                    />
                  </>
                }
              />
            </Show>
            <iframe
              class={styles.frame}
              title={deck.title}
              sandbox="allow-scripts"
              allow="fullscreen"
              srcdoc={deck.html}
              ref={page.setFrame}
              onLoad={() => {
                page.goTo(slideFromSearch(window.location.search));
                page.sendInsets(bar.hidden());
              }}
            />
            <Show when={bar.hidden()}>
              <div class={styles.reveal}>
                <Button
                  icon={ChevronDownIcon}
                  size="sm"
                  label="Mostrar la barra"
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
