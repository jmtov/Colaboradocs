import { validateDeck, validateTheme } from '@colaboradocs/deck-core';
import { fetchSharedDeck, fetchSharedFile } from '@colaboradocs/review-ui';
import { EmptyState, OverlayProvider } from '@enrique/ui';
import FileXIcon from 'lucide-solid/icons/file-x';
import { createResource, Match, Switch } from 'solid-js';
import DeckStageSkeleton from '@/deck/DeckStage/DeckStageSkeleton';
import StatePage from '@/shared/ui/StatePage/StatePage';
import { loadDeckFiles } from '../DeckPage/DeckPage.hooks';
import DeckViewer from '../DeckPage/DeckViewer/DeckViewer';
import { sharedFilePath, sharedFontPath } from '../shared.utils';

/**
 * Una presentación abierta con un enlace, sin PIN y sin nada más de la app: el mismo visor, sin volver ni editar.
 * Si el enlace venció, se anuló o nunca existió, solo dice que ya no sirve (no explica cuál de los tres).
 */
export default function SharedDeckPage(props: { token: string }) {
  const [loaded] = createResource(async () => {
    const shared = await fetchSharedDeck(props.token);
    if (!shared) return null;
    const issues = [
      ...validateTheme(shared.theme),
      ...validateDeck(shared.deck, shared.theme),
    ].filter((issue) => !issue.warning);
    if (issues.length) throw new Error('Presentación no válida');
    // `loadDeckFiles` pide rutas de la app (`/decks/<id>/files/<ruta>`, `/themes/<id>/files/<fuente>`):
    // aquí se piden las mismas cosas, pero por el enlace.
    const files = await loadDeckFiles(
      (path) => {
        const font = /^\/themes\/[^/]+\/files\/(.+)$/.exec(path);
        const asset = /^\/decks\/[^/]+\/files\/(.+)$/.exec(path);
        return fetchSharedFile(
          props.token,
          font
            ? sharedFontPath(font[1] ?? '')
            : sharedFilePath(asset?.[1] ?? ''),
        );
      },
      [shared.theme],
      shared.deck.id,
      shared.files,
    );
    return { deck: shared.deck, theme: shared.theme, files };
  });

  return (
    <OverlayProvider>
      <Switch>
        <Match when={loaded.error || loaded() === null}>
          <StatePage>
            <EmptyState
              icon={FileXIcon}
              title="Este enlace ya no sirve"
              description="Puede haber vencido o haberse anulado. Pide uno nuevo a quien te lo compartió."
            />
          </StatePage>
        </Match>
        <Match when={loaded()} keyed>
          {(shared) => (
            <DeckViewer
              deck={shared.deck}
              theme={shared.theme}
              files={shared.files}
              canEdit={false}
              onEdit={() => {}}
              shared
            />
          )}
        </Match>
        <Match when={loaded.loading}>
          <DeckStageSkeleton label="Cargando la presentación" />
        </Match>
      </Switch>
    </OverlayProvider>
  );
}
