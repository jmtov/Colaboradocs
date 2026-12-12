import ArrowLeftIcon from 'lucide-solid/icons/arrow-left';
import FileXIcon from 'lucide-solid/icons/file-x';
import { Match, Switch } from 'solid-js';
import { DECKS_PATH, navigate } from '@/shared/router/router';
import LoadFailure from '@/shared/ui/LoadFailure/LoadFailure';
import StateCard from '@/shared/ui/StateCard/StateCard';
import StatePage from '@/shared/ui/StatePage/StatePage';
import './editor.css';
import { useDeckEditorPage } from './DeckEditorPage.hooks';
import styles from './DeckEditorPage.module.css';
import DeckEditorSkeleton from './DeckEditorSkeleton/DeckEditorSkeleton';
import Preview from './features/preview/Preview';
import SlideList from './features/slide-list/SlideList';
import SlidePanel from './features/slide-panel/SlidePanel';
import Toolbar from './features/toolbar/Toolbar';
import { useLockPageScroll } from './features/ui/pageScroll.hooks';
import { useScrolling } from './features/ui/scrolling.hooks';

/** El editor de una presentación (solo admins): lista de slides, vista previa en vivo y panel de campos. */
export default function DeckEditorPage(props: { id: string }) {
  const page = useDeckEditorPage(() => props.id);
  const scroll = useScrolling();
  useLockPageScroll();

  return (
    <Switch>
      <Match when={page.opened.error && page.notFound()}>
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
      <Match when={page.opened.error}>
        <StatePage>
          <LoadFailure
            subject="el editor"
            onRetry={() => void page.refetch()}
          />
        </StatePage>
      </Match>
      <Match when={page.opened()}>
        <div class={styles.app} data-deck-editor>
          <header class={styles.toolbar}>
            <Toolbar actions={page.actions} />
          </header>
          <aside class={styles.list}>
            <SlideList />
          </aside>
          <main class={styles.preview}>
            <Preview />
          </main>
          <aside
            class={styles.panel}
            classList={{ [styles.scrolling]: scroll.scrolling() }}
            onScroll={scroll.onScroll}
          >
            <SlidePanel />
          </aside>
        </div>
      </Match>
      <Match when={page.opened.loading}>
        <DeckEditorSkeleton />
      </Match>
    </Switch>
  );
}
