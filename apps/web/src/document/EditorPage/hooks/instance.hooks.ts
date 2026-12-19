import { useNotify, useReview } from '@colaboradocs/review-ui';
import { useOverlay } from '@enrique/ui';
import type { Editor } from '@tiptap/core';
import { createSignal } from 'solid-js';
import {
  isSvg,
  readSvg,
  resizeForDocument,
} from '@/document/editor/image.utils';
import {
  applyLink,
  linkState,
  removeLink,
} from '@/document/editor/link.commands';
import {
  insertImage,
  insertTable,
  inTable,
  runTableAction,
} from '@/document/editor/media.commands';
import { goToSection, sectionAt } from '@/document/editor/section.commands';
import SelectSheet from '@/shared/ui/SelectSheet/SelectSheet';
import ImageSheet from '../components/ImageSheet/ImageSheet';
import LinkSheet from '../components/LinkSheet/LinkSheet';
import { TABLE_OPTIONS } from './instance.constants';

/** El editor Tiptap del documento: la instancia, la sección del cursor y lo que se hace en el cursor. */
export function useEditorInstance() {
  const overlay = useOverlay();
  const review = useReview();
  const notify = useNotify();
  const [editor, setEditor] = createSignal<Editor>();
  // La sección donde está el cursor (de ahí sale el panel de la sección actual).
  const [currentId, setCurrentId] = createSignal<string>();

  /** El editor del documento está listo: sigue al cursor para saber en qué sección está. */
  function ready(instance: Editor) {
    setEditor(instance);
    setCurrentId(sectionAt(instance));
    instance.on('transaction', () => setCurrentId(sectionAt(instance)));
  }

  function goTo(id: string) {
    const instance = editor();
    if (instance) goToSection(instance, id);
  }

  /** Poner, cambiar o quitar el enlace del cursor o de la selección. */
  async function link() {
    const instance = editor();
    if (!instance) return;
    const result = await overlay.sheet(LinkSheet, {
      state: linkState(instance),
    });
    if (!result) return;
    if ('remove' in result) removeLink(instance);
    else applyLink(instance, result.url, result.text);
  }

  /** Poner una imagen en el cursor: se elige, se reduce, se sube como adjunto y se inserta. */
  async function image() {
    const instance = editor();
    if (!instance) return;
    const picked = await overlay.sheet(ImageSheet, {});
    if (!picked) return;
    // Un SVG es un dibujo vectorial: se sube tal cual (reducirlo lo volvería píxeles).
    const reduced = isSvg(picked.file)
      ? await readSvg(picked.file)
      : await resizeForDocument(picked.file);
    if (!reduced) {
      notify.error(
        'Esa imagen no se pudo leer o pesa demasiado. Prueba con otra.',
      );
      return;
    }
    try {
      insertImage(instance, await review.images.upload(reduced), picked.alt);
    } catch {
      notify.error('No se pudo subir la imagen. Intenta de nuevo.');
    }
  }

  /** Sin tabla en el cursor, inserta una; dentro de una, ofrece qué hacerle. */
  async function table() {
    const instance = editor();
    if (!instance) return;
    if (!inTable(instance)) {
      insertTable(instance);
      return;
    }
    const picked = await overlay.sheet(SelectSheet, {
      subtitle: 'Tabla',
      title: 'Editar la tabla',
      items: TABLE_OPTIONS,
      selection: 'single' as const,
      mode: 'tap' as const,
      searchAbove: TABLE_OPTIONS.length,
      selected: [],
    });
    const action = TABLE_OPTIONS.find(
      (option) => option.id === picked?.[0],
    )?.id;
    if (action) runTableAction(instance, action);
  }

  return { editor, ready, currentId, goTo, link, image, table };
}

export type EditorInstance = ReturnType<typeof useEditorInstance>;
