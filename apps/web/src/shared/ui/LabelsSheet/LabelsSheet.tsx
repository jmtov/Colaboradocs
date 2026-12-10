import { BottomSheet, Button } from '@colaboradocs/review-ui';
import CheckIcon from 'lucide-solid/icons/check';
import FolderPlusIcon from 'lucide-solid/icons/folder-plus';
import PlusIcon from 'lucide-solid/icons/plus';
import CloseIcon from 'lucide-solid/icons/x';
import { Show } from 'solid-js';
import LabelPicker from '@/shared/ui/LabelPicker/LabelPicker';
import { useLabelsSheet } from './LabelsSheet.hooks';
import styles from './LabelsSheet.module.css';
import type { LabelsSheetProps } from './LabelsSheet.types';

/** Elegir las etiquetas de un documento o una presentación, de entre las del catálogo. */
export default function LabelsSheet(props: LabelsSheetProps) {
  const sheet = useLabelsSheet(props);

  return (
    <BottomSheet
      open={props.open}
      kicker={props.kicker}
      title={props.subject ? `Etiquetas de «${props.subject}»` : 'Etiquetas'}
      compact
      onClose={props.onClose}
    >
      <div class={styles.content}>
        <Show
          when={sheet.labels().length > 0}
          fallback={
            <p class={styles.empty}>
              Todavía no hay etiquetas.
              {sheet.canCreate()
                ? ''
                : ' Un admin puede crearlas en Configuración.'}
            </p>
          }
        >
          <LabelPicker
            options={sheet.labels()}
            groups={sheet.groups()}
            selected={sheet.selected()}
            onChange={sheet.setSelected}
          />
        </Show>
        <Show when={sheet.canCreate()}>
          <div class={styles.create}>
            <Button icon={PlusIcon} onClick={sheet.createLabel}>
              Nueva etiqueta
            </Button>
            <Button icon={FolderPlusIcon} onClick={sheet.createGroup}>
              Nuevo grupo
            </Button>
          </div>
        </Show>
        <div class={styles.footer}>
          <div class={styles.bar}>
            <p class={styles.count}>
              {sheet.selected().length}{' '}
              {sheet.selected().length === 1 ? 'elegida' : 'elegidas'}
            </p>
            <div class={styles.row}>
              <Button icon={CloseIcon} onClick={sheet.clear}>
                Quitar todas
              </Button>
              <Button icon={CheckIcon} variant="primary" onClick={sheet.save}>
                Guardar
              </Button>
            </div>
          </div>
        </div>
      </div>
    </BottomSheet>
  );
}
