import {
  MAX_COMMENT_LENGTH,
  type ReviewerLabel,
} from '@colaboradocs/review-core';
import { Button } from '@enrique/ui';
import SendIcon from 'lucide-solid/icons/send';
import CloseIcon from 'lucide-solid/icons/x';
import { createSignal, createUniqueId, Show } from 'solid-js';
import MentionList from '../MentionList/MentionList';
import { useMentionPicker } from './CommentComposer.hooks';
import styles from './CommentComposer.module.css';

/** Pantallas táctiles: ahí el teclado trae su propia tecla de enviar. */
const COARSE_POINTER = window.matchMedia('(pointer: coarse)');

/** A cuántos caracteres del tope se muestra el contador. */
const COUNTER_MARGIN = 300;

type Props = {
  placeholder: string;
  /** Nombre accesible del campo; por omisión, el placeholder. */
  label?: string;
  submitLabel: string;
  /** A quiénes se puede mencionar con «@». */
  people: ReviewerLabel[];
  /** Con texto de partida, es una edición. */
  initialValue?: string;
  maxLength?: number;
  /** Devuelve true si se guardó: ahí se vacía el campo. */
  onSubmit: (text: string) => Promise<boolean>;
  onCancel?: () => void;
};

export default function CommentComposer(props: Props) {
  const [text, setText] = createSignal(props.initialValue ?? '');
  const [busy, setBusy] = createSignal(false);
  const mentions = useMentionPicker(text, setText, () => props.people);
  const formId = `comment-composer-${createUniqueId()}`;
  const maxLength = () => props.maxLength ?? MAX_COMMENT_LENGTH;

  async function send() {
    const value = text().trim();
    if (!value || busy()) return;
    setBusy(true);
    const saved = await props.onSubmit(value);
    setBusy(false);
    if (saved) setText('');
  }

  return (
    <form
      id={formId}
      class={styles.composer}
      onSubmit={(event) => {
        event.preventDefault();
        void send();
      }}
    >
      <textarea
        class={styles.field}
        placeholder={props.placeholder}
        aria-label={props.label ?? props.placeholder}
        maxLength={maxLength()}
        value={text()}
        onInput={(event) => mentions.onInput(event.currentTarget)}
        onClick={(event) => mentions.track(event.currentTarget)}
        onKeyUp={(event) => mentions.track(event.currentTarget)}
        onKeyDown={(event) => {
          if (mentions.onKeyDown(event)) return event.preventDefault();
          // Enter envía; Mayús+Enter es salto de línea. En el celular, Enter es salto de línea.
          if (
            event.key === 'Enter' &&
            !event.shiftKey &&
            !event.isComposing &&
            !COARSE_POINTER.matches
          ) {
            event.preventDefault();
            event.currentTarget.form?.requestSubmit();
          }
        }}
      />
      <MentionList
        people={mentions.suggestions()}
        active={mentions.active()}
        onPick={mentions.pick}
      />
      <footer class={styles.footer}>
        <Show when={text().length >= maxLength() - COUNTER_MARGIN}>
          <span class={styles.count}>
            {text().length}/{maxLength()}
          </span>
        </Show>
        <Show when={props.onCancel}>
          <Button icon={CloseIcon} size="sm" onClick={props.onCancel}>
            Cancelar
          </Button>
        </Show>
        <Button
          icon={SendIcon}
          size="sm"
          variant="solid"
          type="submit"
          form={formId}
          disabled={busy() || !text().trim()}
        >
          {busy() ? 'Enviando…' : props.submitLabel}
        </Button>
      </footer>
    </form>
  );
}
