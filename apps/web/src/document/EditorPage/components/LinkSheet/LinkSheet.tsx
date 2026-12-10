import { BottomSheet, Button } from '@colaboradocs/review-ui';
import CheckIcon from 'lucide-solid/icons/check';
import TrashIcon from 'lucide-solid/icons/trash';
import CloseIcon from 'lucide-solid/icons/x';
import { createSignal, Show } from 'solid-js';
import { normalizeLinkUrl } from '@/document/editor/link.utils';
import { FieldGroup, FieldRow } from '@/shared/ui/FieldGroup/FieldGroup';
import fieldStyles from '@/shared/ui/FieldGroup/FieldInput.module.css';
import styles from './LinkSheet.module.css';
import type { LinkSheetProps } from './LinkSheet.types';

/** Un enlace del texto: cómo se lee (parte de lo seleccionado) y a dónde lleva. */
export default function LinkSheet(props: LinkSheetProps) {
  const [url, setUrl] = createSignal(props.state.href);
  const [text, setText] = createSignal(props.state.text);
  const normalized = () => normalizeLinkUrl(url());
  // Una selección de varios renglones se enlaza como está: no tiene un solo texto.
  const askText = () => !props.state.multiline;
  const [tried, setTried] = createSignal(false);
  const textError = () =>
    tried() && askText() && text().trim() === ''
      ? 'Escribe cómo se lee el enlace.'
      : undefined;
  const urlError = () => {
    if (url().trim() === '')
      return tried() ? 'Escribe la dirección.' : undefined;
    return normalized() === null
      ? 'Esa dirección no sirve como enlace.'
      : undefined;
  };

  function apply() {
    const finalUrl = normalized();
    setTried(true);
    if (!finalUrl || (askText() && text().trim() === '')) return;
    props.close({ url: finalUrl, text: text().trim() });
  }

  return (
    <BottomSheet
      open={props.open}
      kicker="Texto"
      title={props.state.active ? 'Editar el enlace' : 'Agregar un enlace'}
      compact
      onClose={props.onClose}
    >
      <div class={styles.content}>
        <FieldGroup
          title="Enlace"
          hint="Una página web, un correo o un documento de este espacio (por ejemplo /d/acta-2026-11-18)."
        >
          <Show when={askText()}>
            <FieldRow label="Texto" error={textError()}>
              <input
                class={fieldStyles.input}
                value={text()}
                maxLength={200}
                placeholder="Cómo se lee"
                onInput={(event) => setText(event.currentTarget.value)}
              />
            </FieldRow>
          </Show>
          <FieldRow label="Dirección" error={urlError()}>
            <input
              class={fieldStyles.input}
              value={url()}
              inputMode="url"
              autocapitalize="none"
              placeholder="https://…"
              onInput={(event) => setUrl(event.currentTarget.value)}
            />
          </FieldRow>
        </FieldGroup>

        <div class={styles.row}>
          <Show when={props.state.active}>
            <Button
              icon={TrashIcon}
              variant="danger"
              onClick={() => props.close({ remove: true })}
            >
              Quitar enlace
            </Button>
          </Show>
          <span class={styles.gap} />
          <Button icon={CloseIcon} onClick={() => props.close()}>
            Cancelar
          </Button>
          <Button icon={CheckIcon} variant="primary" onClick={apply}>
            Aplicar
          </Button>
        </div>
      </div>
    </BottomSheet>
  );
}
