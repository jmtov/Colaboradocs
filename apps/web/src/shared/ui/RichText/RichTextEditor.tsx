import type { RichDoc } from '@colaboradocs/review-core';
import Heading3Icon from 'lucide-solid/icons/heading-3';
import Heading4Icon from 'lucide-solid/icons/heading-4';
import ItalicIcon from 'lucide-solid/icons/italic';
import BoldIcon from 'lucide-solid/icons/letter-b';
import LinkIcon from 'lucide-solid/icons/link';
import ListIcon from 'lucide-solid/icons/list';
import ListOrderedIcon from 'lucide-solid/icons/list-ordered';
import { type Component, Show } from 'solid-js';
import { useRichTextEditor } from './RichTextEditor.hooks';
import styles from './RichTextEditor.module.css';

type Props = {
  /** El valor de partida; se lee una sola vez. */
  value: RichDoc | null;
  /** Cada cambio: el documento, o `null` si no queda texto. */
  onChange: (value: RichDoc | null) => void;
  /** Lo que lee un lector de pantalla al entrar al campo. */
  label: string;
};

/** El editor de texto con formato básico: negrita, cursiva, enlace y listas. */
export default function RichTextEditor(props: Props) {
  const editor = useRichTextEditor({
    label: props.label,
    value: props.value,
    onChange: (value) => props.onChange(value),
  });

  const button = (
    label: string,
    Icon: Component<{ 'aria-hidden'?: 'true' }>,
    name: string,
    onClick: () => void,
    attrs?: { level: number },
  ) => (
    <button
      type="button"
      data-flat
      class={styles.tool}
      aria-label={label}
      aria-pressed={editor.active(name, attrs)}
      // El editor no pierde el cursor al tocar la barra.
      onMouseDown={(event) => event.preventDefault()}
      onClick={onClick}
    >
      <Icon aria-hidden="true" />
    </button>
  );

  return (
    <div class={styles.editor}>
      <div class={styles.toolbar} role="toolbar" aria-label="Formato">
        {button(
          'Sección',
          Heading3Icon,
          'heading',
          () => editor.toggleHeading(3),
          { level: 3 },
        )}
        {button(
          'Subsección',
          Heading4Icon,
          'heading',
          () => editor.toggleHeading(4),
          { level: 4 },
        )}
        {button('Negrita', BoldIcon, 'bold', editor.toggleBold)}
        {button('Cursiva', ItalicIcon, 'italic', editor.toggleItalic)}
        {button(
          'Lista con viñetas',
          ListIcon,
          'bulletList',
          editor.toggleBullets,
        )}
        {button(
          'Lista numerada',
          ListOrderedIcon,
          'orderedList',
          editor.toggleNumbers,
        )}
        {button('Enlace', LinkIcon, 'link', editor.openLink)}
      </div>
      <Show when={editor.linkOpen()}>
        <div class={styles.link}>
          <input
            class={styles.url}
            type="url"
            inputmode="url"
            placeholder="https://…"
            aria-label="Dirección del enlace"
            value={editor.href()}
            onInput={(event) => editor.setHref(event.currentTarget.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.preventDefault();
                editor.applyLink();
              }
            }}
          />
          <button
            type="button"
            data-flat
            class={styles.action}
            onClick={editor.applyLink}
          >
            Poner
          </button>
          <button
            type="button"
            data-flat
            class={styles.action}
            onClick={editor.removeLink}
          >
            Quitar
          </button>
        </div>
      </Show>
      <div ref={editor.setElement} class={styles.surface} />
    </div>
  );
}
