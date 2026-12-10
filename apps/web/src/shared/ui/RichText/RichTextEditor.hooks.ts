import { parseDescription, type RichDoc } from '@colaboradocs/review-core';
import { Editor } from '@tiptap/core';
import { createSignal, onCleanup, onMount } from 'solid-js';
import { createRichTextExtensions } from './richText.extensions';

type Options = {
  /** Lo que lee un lector de pantalla al entrar al campo. */
  label: string;
  /** Se lee una sola vez, al montar: los cambios posteriores del padre no pisan lo que se escribe. */
  value: RichDoc | null;
  onChange: (value: RichDoc | null) => void;
};

/** Monta Tiptap en un elemento (no hay wrapper oficial para Solid) y expone las acciones de la barra. */
export function useRichTextEditor(options: Options) {
  let element!: HTMLDivElement;
  let editor: Editor | undefined;
  // Sube con cada transacción: los botones de la barra se vuelven a evaluar.
  const [tick, setTick] = createSignal(0);
  const [linkOpen, setLinkOpen] = createSignal(false);
  const [href, setHref] = createSignal('');

  onMount(() => {
    editor = new Editor({
      element,
      extensions: createRichTextExtensions(),
      content: options.value ?? '',
      editorProps: {
        attributes: {
          role: 'textbox',
          'aria-multiline': 'true',
          'aria-label': options.label,
        },
      },
      onUpdate: ({ editor: current }) => {
        const parsed = parseDescription(current.getJSON());
        // Un documento que no valida (no debería pasar con este esquema) no se propaga.
        if (parsed.ok) options.onChange(parsed.value);
      },
      onTransaction: () => setTick((value) => value + 1),
    });
  });
  onCleanup(() => editor?.destroy());

  const active = (name: string, attrs?: { level: number }): boolean => {
    tick();
    return editor?.isActive(name, attrs) ?? false;
  };

  function openLink() {
    if (!editor) return;
    setHref(editor.getAttributes('link').href ?? '');
    setLinkOpen(true);
  }

  function applyLink() {
    const url = href().trim();
    if (editor && url) {
      editor
        .chain()
        .focus()
        .extendMarkRange('link')
        .setLink({ href: url })
        .run();
    }
    setLinkOpen(false);
  }

  function removeLink() {
    editor?.chain().focus().extendMarkRange('link').unsetLink().run();
    setLinkOpen(false);
  }

  return {
    setElement: (value: HTMLDivElement) => {
      element = value;
    },
    active,
    toggleHeading: (level: 3 | 4) =>
      editor?.chain().focus().toggleHeading({ level }).run(),
    toggleBold: () => editor?.chain().focus().toggleBold().run(),
    toggleItalic: () => editor?.chain().focus().toggleItalic().run(),
    toggleBullets: () => editor?.chain().focus().toggleBulletList().run(),
    toggleNumbers: () => editor?.chain().focus().toggleOrderedList().run(),
    linkOpen,
    href,
    setHref,
    openLink,
    applyLink,
    removeLink,
    closeLink: () => setLinkOpen(false),
  };
}
