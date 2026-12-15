import type { SheetLayerProps } from '@colaboradocs/review-ui';
import { Sheet } from '@enrique/ui';
import { For, Show } from 'solid-js';
import PersonPill from '@/shared/ui/PersonPill/PersonPill';
import { useVersionsSheet } from './VersionsSheet.hooks';
import styles from './VersionsSheet.module.css';
import { describeVersion } from './VersionsSheet.utils';

type Props = SheetLayerProps & {
  documentId: string;
};

/** Hoja con las versiones del documento: la actual y las que se reemplazaron. */
export default function VersionsSheet(props: Props) {
  const sheet = useVersionsSheet({
    documentId: () => props.documentId,
  });

  return (
    <Sheet
      open={props.open}
      subtitle="Documento"
      title="Versiones"
      onClose={props.onClose}
      closeButton
      autofocus={false}
    >
      <Show
        when={!sheet.versions.error}
        fallback={<p class={styles.note}>No pude cargar las versiones.</p>}
      >
        <Show
          when={sheet.versions()}
          fallback={<p class={styles.note}>Cargando…</p>}
        >
          {(items) => (
            <ol class={styles.list}>
              <For each={items()}>
                {(item) => (
                  <li class={styles.item}>
                    <span class={styles.version}>
                      {item.created ? 'Creación' : item.version}
                      <Show when={item.current}>
                        <span class={styles.badge}>Actual</span>
                      </Show>
                    </span>
                    <span class={styles.detail}>{describeVersion(item)}</span>
                    <Show when={item.by}>
                      {(by) => (
                        <span class={styles.by}>
                          Por
                          <PersonPill
                            variant="text"
                            name={by().name}
                            src={sheet.avatarOf(item.byId, by().avatarAt)}
                            title="Ver quién es"
                            onClick={() =>
                              sheet.openPerson({
                                id: item.byId,
                                name: by().name,
                                municipality: by().municipality,
                                avatarAt: by().avatarAt,
                              })
                            }
                          />
                        </span>
                      )}
                    </Show>
                  </li>
                )}
              </For>
            </ol>
          )}
        </Show>
      </Show>
    </Sheet>
  );
}
