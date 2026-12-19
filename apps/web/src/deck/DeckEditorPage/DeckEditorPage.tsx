import { EmptyState } from '@enrique/ui';
import ArrowLeftIcon from 'lucide-solid/icons/arrow-left';
import FileXIcon from 'lucide-solid/icons/file-x';
import { Match, Switch } from 'solid-js';
import { useElementSize } from '@/shared/hooks/useElementSize/useElementSize';
import { DECKS_PATH, navigate } from '@/shared/router/router';
import LoadFailure from '@/shared/ui/LoadFailure/LoadFailure';
import StatePage from '@/shared/ui/StatePage/StatePage';
import './editor.css';
import { useDeckEditorPage } from './DeckEditorPage.hooks';
import styles from './DeckEditorPage.module.css';
import DeckEditorSkeleton from './DeckEditorSkeleton/DeckEditorSkeleton';
import Preview from './features/preview/Preview';
import Toolbar from './features/toolbar/Toolbar';
import { useLockPageScroll } from './features/ui/pageScroll.hooks';

/** El editor de una presentación (solo admins): vista previa en vivo a pantalla completa; la lista de slides y los campos van en hojas (barra de abajo, ver Toolbar). */
export default function DeckEditorPage(props: { id: string }) {
  const page = useDeckEditorPage(() => props.id);
  useLockPageScroll();
  const top = useElementSize();
  const dock = useElementSize();

  return (
    <Switch>
      <Match when={page.opened.error && page.notFound()}>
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
      <Match when={page.opened.error}>
        <StatePage>
          <LoadFailure
            subject="el editor"
            onRetry={() => void page.refetch()}
          />
        </StatePage>
      </Match>
      <Match when={page.opened()}>
        <div
          class={styles.app}
          data-deck-editor
          // biome-ignore lint/plugin: lo que tapan las barras es un dato de runtime (lo mide `useElementSize`)
          style={{
            '--bar-top-h': `${top.size().height}px`,
            '--bar-bottom-h': `${dock.size().height}px`,
          }}
        >
          <main class={styles.preview}>
            <Preview />
          </main>
          <div class={styles.toolbar}>
            <Toolbar
              actions={page.actions}
              topRef={top.ref}
              dockRef={dock.ref}
            />
          </div>
        </div>
      </Match>
      <Match when={page.opened.loading}>
        <DeckEditorSkeleton />
      </Match>
    </Switch>
  );
}
