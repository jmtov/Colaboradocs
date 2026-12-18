import { useOverlay } from '@colaboradocs/review-ui';
import type { SelectItem } from '@enrique/ui';
import type { Editor } from '@tiptap/core';
import AtSignIcon from 'lucide-solid/icons/at-sign';
import ImageIcon from 'lucide-solid/icons/image';
import LinkIcon from 'lucide-solid/icons/link';
import QuoteIcon from 'lucide-solid/icons/quote';
import NoteIcon from 'lucide-solid/icons/sticky-note';
import TableIcon from 'lucide-solid/icons/table';
import { addNote, hasNote } from '@/document/editor/section.commands';
import {
  applyStyle,
  type BlockStyle,
  styleAt,
} from '@/document/editor/style.commands';
import SelectSheet from '@/shared/ui/SelectSheet/SelectSheet';
import { STYLE_OPTIONS } from './CompactActions.constants';
import type { CompactActionsProps } from './CompactActions.types';

type InsertOption = SelectItem & { run: () => void };

/** Las dos hojas de la barra angosta: el estilo del renglón y lo que se inserta. */
export function useCompactActions(props: CompactActionsProps) {
  const overlay = useOverlay();

  async function pickStyle() {
    const editor = props.editor;
    if (!editor) return;
    const picked = await overlay.sheet(SelectSheet, {
      subtitle: 'Renglón',
      title: 'Estilo',
      items: STYLE_OPTIONS,
      selection: 'single' as const,
      mode: 'tap' as const,
      searchAbove: STYLE_OPTIONS.length,
      selected: [styleAt(editor)],
    });
    const style = picked?.[0];
    if (style) applyStyle(editor, style as BlockStyle);
  }

  /** Lo que se puede insertar, según dónde está el cursor. */
  function insertOptions(editor: Editor): InsertOption[] {
    const options: InsertOption[] = [];
    const { onLink, onMention, onCite, onImage, onTable } = props;
    if (onLink) {
      const editing = editor.isActive('link');
      options.push({
        id: 'link',
        title: editing ? 'Editar enlace' : 'Enlace',
        description: 'Lleva a una página, un correo o un documento.',
        icon: LinkIcon,
        run: onLink,
      });
    }
    if (onMention) {
      options.push({
        id: 'mention',
        title: 'Mención',
        description: 'Una persona del espacio; al tocarla se ve su tarjeta.',
        icon: AtSignIcon,
        run: onMention,
      });
    }
    if (onCite) {
      options.push({
        id: 'cite',
        title: 'Cita',
        description: 'Una referencia de la bibliografía, en el cursor.',
        icon: QuoteIcon,
        run: onCite,
      });
    }
    if (onImage) {
      options.push({
        id: 'image',
        title: 'Imagen',
        description: 'Sube una imagen y la pone en el cursor.',
        icon: ImageIcon,
        run: onImage,
      });
    }
    if (onTable) {
      options.push({
        id: 'table',
        title: editor.isActive('table') ? 'Editar la tabla' : 'Tabla',
        description: editor.isActive('table')
          ? 'Agregar o quitar filas y columnas.'
          : 'Una tabla simple de 3 × 3.',
        icon: TableIcon,
        run: onTable,
      });
    }
    const noted = hasNote(editor);
    options.push({
      id: 'note',
      title: noted ? 'Ir a la nota' : 'Nota «Para qué sirve»',
      description: noted
        ? 'La sección ya tiene una: lleva el cursor a ella.'
        : 'Va al inicio de la sección.',
      icon: NoteIcon,
      run: () => addNote(editor),
    });
    return options;
  }

  async function pickInsert() {
    const editor = props.editor;
    if (!editor) return;
    const options = insertOptions(editor);
    const picked = await overlay.sheet(SelectSheet, {
      subtitle: 'En el cursor',
      title: 'Insertar',
      items: options,
      selection: 'single' as const,
      mode: 'tap' as const,
      searchAbove: options.length,
      selected: [],
    });
    options.find((option) => option.id === picked?.[0])?.run();
  }

  return { pickStyle, pickInsert };
}
