import { EmptyState } from '@enrique/ui';
import ArrowLeftIcon from 'lucide-solid/icons/arrow-left';
import FileXIcon from 'lucide-solid/icons/file-x';
import LockIcon from 'lucide-solid/icons/lock';
import { Match, Switch } from 'solid-js';
import DeckStage, { useBarSizes } from '@/deck/DeckStage/DeckStage';
import DeckStageSkeleton from '@/deck/DeckStage/DeckStageSkeleton';
import { DECKS_PATH, navigate } from '@/shared/router/router';
import LoadFailure from '@/shared/ui/LoadFailure/LoadFailure';
import StatePage from '@/shared/ui/StatePage/StatePage';
import './editor.css';
import { useDeckEditorPage } from './DeckEditorPage.hooks';
import Preview from './features/preview/Preview';
import Toolbar from './features/toolbar/Toolbar';
import { useLockPageScroll } from './features/ui/pageScroll.hooks';

/** El editor de una presentación (admins y quienes la editan): vista previa en vivo a pantalla completa; la lista de slides y los campos van en hojas (barra de abajo, ver Toolbar). */
export default function DeckEditorPage(props: { id: string }) {
  const page = useDeckEditorPage(() => props.id);
  useLockPageScroll();
  const sizes = useBarSizes();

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
      <Match when={page.opened.error && page.forbidden()}>
        <StatePage>
          <EmptyState
            icon={LockIcon}
            title="No puedes editar esta presentación"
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
        <DeckStage
          editor
          sizes={sizes}
          deck={<Preview />}
          bars={
            <Toolbar
              actions={page.actions}
              topRef={sizes.top.ref}
              dockRef={sizes.bottom.ref}
            />
          }
        />
      </Match>
      <Match when={page.opened.loading}>
        <DeckStageSkeleton dock label="Abriendo el editor" />
      </Match>
    </Switch>
  );
}
