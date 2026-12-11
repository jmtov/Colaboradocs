import { BottomSheet, Button } from '@colaboradocs/review-ui';
import CheckIcon from 'lucide-solid/icons/check';
import CloseIcon from 'lucide-solid/icons/x';
import { createSignal } from 'solid-js';
import { FieldGroup, FieldRow } from '@/shared/ui/FieldGroup/FieldGroup';
import fieldStyles from '@/shared/ui/FieldGroup/FieldInput.module.css';
import FilePicker from '@/shared/ui/FilePicker/FilePicker';
import styles from './ImageSheet.module.css';
import type { ImageSheetProps } from './ImageSheet.types';

/** Una imagen para el documento: el archivo y cómo se describe (para quien no la ve). */
export default function ImageSheet(props: ImageSheetProps) {
  const [file, setFile] = createSignal<File>();
  const [alt, setAlt] = createSignal('');

  const valid = () => file() !== undefined && alt().trim() !== '';

  function apply() {
    const picked = file();
    if (!picked || !valid()) return;
    props.close({ file: picked, alt: alt().trim() });
  }

  return (
    <BottomSheet
      open={props.open}
      kicker="En el cursor"
      title="Agregar una imagen"
      compact
      onClose={props.onClose}
    >
      <div class={styles.content}>
        <FilePicker
          accept="image/png,image/jpeg,image/webp,image/svg+xml"
          hint="PNG, JPEG, WebP o SVG; las fotos se reducen antes de subirlas"
          file={file() ?? null}
          reading={false}
          onFile={setFile}
        />
        <FieldGroup
          title="Descripción"
          hint="Qué muestra la imagen. La lee quien usa lector de pantalla y se ve si la imagen no carga."
        >
          <FieldRow label="Texto alternativo">
            <input
              class={fieldStyles.input}
              value={alt()}
              maxLength={300}
              placeholder="Por ejemplo: esquema del proceso de revisión"
              onInput={(event) => setAlt(event.currentTarget.value)}
            />
          </FieldRow>
        </FieldGroup>
        <div class={styles.row}>
          <span class={styles.gap} />
          <Button icon={CloseIcon} onClick={() => props.close()}>
            Cancelar
          </Button>
          <Button
            icon={CheckIcon}
            variant="primary"
            disabled={!valid()}
            onClick={apply}
          >
            Insertar
          </Button>
        </div>
      </div>
    </BottomSheet>
  );
}
