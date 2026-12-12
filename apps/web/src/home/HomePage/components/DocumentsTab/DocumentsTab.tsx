import type { DocumentListItem } from '@colaboradocs/review-core';
import SearchXIcon from 'lucide-solid/icons/search-x';
import XIcon from 'lucide-solid/icons/x';
import { For, Show } from 'solid-js';
import { editPath } from '@/shared/router/router';
import ListFilter from '@/shared/ui/ListFilter/ListFilter';
import StateCard from '@/shared/ui/StateCard/StateCard';
import AddCard from '../AddCard/AddCard';
import CardGrid from '../CardGrid/CardGrid';
import DocumentCard from '../DocumentCard/DocumentCard';
import GridMessage from '../GridMessage/GridMessage';
import { useDocumentsTab } from './DocumentsTab.hooks';
import styles from './DocumentsTab.module.css';

type Props = {
  documents: DocumentListItem[];
  isAdmin: boolean;
};

/** El tab de documentos: buscador, filtro por tipo y etiqueta, las tarjetas y, para admins, los archivados. */
export default function DocumentsTab(props: Props) {
  const tab = useDocumentsTab(
    () => props.documents,
    () => props.isAdmin,
  );
  const filtering = () => tab.visible().length !== props.documents.length;
  /** Con filtro y sin coincidencias, «Nuevo documento» sobra: la salida es quitar el filtro. */
  const noMatches = () =>
    props.documents.length > 0 && tab.visible().length === 0;

  return (
    <>
      <section class={styles.section}>
        <ListFilter
          summary={
            filtering()
              ? `${tab.visible().length} de ${props.documents.length}`
              : null
          }
          placeholder="Buscar documentos"
          query={tab.query()}
          onQuery={tab.setQuery}
          canFilter={tab.kinds().length > 1 || tab.labels().length > 0}
          onOpenFilters={() => void tab.openFilters()}
          activeLabel={tab.activeLabel()}
          onClear={tab.clearFilters}
        />
        <CardGrid>
          <For each={tab.visible()}>
            {(document) => (
              <DocumentCard document={document} isAdmin={props.isAdmin} />
            )}
          </For>

          <Show when={noMatches()}>
            <GridMessage>
              <StateCard
                compact
                icon={SearchXIcon}
                title="Ningún documento coincide"
                description="Cambia los filtros para ver otros resultados."
                action={{
                  label: 'Quitar el filtro',
                  icon: XIcon,
                  onClick: tab.clearFilter,
                }}
              />
            </GridMessage>
          </Show>
          <Show when={!noMatches()}>
            <AddCard
              label="Nuevo documento"
              hint={
                props.isAdmin
                  ? 'Desde cero, Word, Markdown o JSON'
                  : 'Desde cero'
              }
              onClick={tab.openUpload}
            />
          </Show>
        </CardGrid>
      </section>
      <Show when={tab.drafts().length > 0}>
        <details class={styles.archived} open>
          <summary class={styles.archivedSummary}>
            {props.isAdmin ? 'Borradores' : 'Mis borradores'}
            <span class={styles.count}>{tab.drafts().length}</span>
          </summary>
          <ul class={styles.archivedList}>
            <For each={tab.drafts()}>
              {(draft) => (
                <li class={styles.archivedItem}>
                  <a class={styles.draftLink} href={editPath(draft.id)}>
                    {draft.title}
                  </a>
                  <span class={styles.meta}>
                    {draft.isNew ? 'nuevo' : 'cambios sin publicar'}
                    {props.isAdmin && draft.author
                      ? ` · ${draft.author.name}`
                      : ''}
                  </span>
                </li>
              )}
            </For>
          </ul>
        </details>
      </Show>
      <Show when={tab.archived().length > 0}>
        <details class={styles.archived}>
          <summary class={styles.archivedSummary}>
            Archivados
            <span class={styles.count}>{tab.archived().length}</span>
          </summary>
          <p class={styles.archivedHint}>
            Solo los ven admins y no se pueden abrir. Para recuperar uno, vuelve
            a subirlo.
          </p>
          <ul class={styles.archivedList}>
            <For each={tab.archived()}>
              {(document) => (
                <li class={styles.archivedItem}>
                  <span>{document.title}</span>
                  <span class={styles.meta}>
                    {document.id} · {document.updated}
                  </span>
                </li>
              )}
            </For>
          </ul>
        </details>
      </Show>
    </>
  );
}
