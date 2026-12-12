import type { DocumentKind } from '@colaboradocs/review-core';
import { useReview } from '@colaboradocs/review-ui';
import { Button, Sheet } from '@enrique/ui';
import CheckIcon from 'lucide-solid/icons/check';
import CloseIcon from 'lucide-solid/icons/x';
import { Show } from 'solid-js';
import { labelGroups, labelItems } from '@/label/label.utils';
import { FieldGroup } from '@/shared/ui/FieldGroup/FieldGroup';
import ItemSelectField from '@/shared/ui/ItemSelectField/ItemSelectField';
import { useFiltersSheet } from './FiltersSheet.hooks';
import styles from './FiltersSheet.module.css';
import type { FiltersSheetProps } from './FiltersSheet.types';

/** Filtros de la lista de documentos: tipo y etiqueta. Resuelve con lo elegido, o sin resultado si se cierra sin aplicar. */
export default function FiltersSheet(props: FiltersSheetProps) {
  const review = useReview();
  const sheet = useFiltersSheet(props);

  return (
    <Sheet
      open={props.open}
      subtitle="Documentos"
      title="Filtros"
      onClose={props.onClose}
      closeButton
      autofocus={false}
    >
      <div class={styles.content}>
        <FieldGroup title="Filtrar">
          <ItemSelectField
            label="Tipo"
            kicker="Documentos"
            placeholder="Todos"
            selection="single"
            items={props.kinds.map((entry) => ({
              id: entry.kind,
              title: entry.title,
              tag: String(entry.count),
            }))}
            value={sheet.kind() === null ? [] : [sheet.kind() as string]}
            onChange={(ids) =>
              sheet.setKind((ids[0] as DocumentKind | undefined) ?? null)
            }
            sheet={{ noneLabel: 'Todos' }}
          />
          <Show when={props.downloadedCount > 0 || props.downloaded}>
            <ItemSelectField
              label="Sin conexión"
              kicker="Documentos"
              placeholder="Todos"
              selection="single"
              items={[
                {
                  id: 'downloaded',
                  title: 'Descargados',
                  tag: String(props.downloadedCount),
                },
              ]}
              value={sheet.downloaded() ? ['downloaded'] : []}
              onChange={(ids) => sheet.setDownloaded(ids.length > 0)}
              sheet={{ noneLabel: 'Todos' }}
            />
          </Show>
          <Show when={props.labels.length > 0}>
            <ItemSelectField
              label="Etiqueta"
              kicker="Documentos"
              placeholder="Todas"
              selection="single"
              items={labelItems(props.labels)}
              groups={labelGroups(review.labels.groups())}
              value={
                sheet.labelId() === null ? [] : [sheet.labelId() as string]
              }
              onChange={(ids) => sheet.setLabelId(ids[0] ?? null)}
              sheet={{ noneLabel: 'Todas', searchLabel: 'Buscar etiquetas' }}
            />
          </Show>
        </FieldGroup>
        <div class={styles.row}>
          <Button icon={CloseIcon} onClick={sheet.clear}>
            Quitar filtros
          </Button>
          <Button icon={CheckIcon} variant="solid" onClick={sheet.apply}>
            Aplicar
          </Button>
        </div>
      </div>
    </Sheet>
  );
}
