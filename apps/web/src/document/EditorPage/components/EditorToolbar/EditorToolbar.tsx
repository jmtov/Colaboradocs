import { IconButton } from '@enrique/ui';
import type { Editor } from '@tiptap/core';
import AtSignIcon from 'lucide-solid/icons/at-sign';
import RowsPlusIcon from 'lucide-solid/icons/between-horizontal-end';
import ColumnsIcon from 'lucide-solid/icons/between-vertical-end';
import ImageIcon from 'lucide-solid/icons/image';
import LinkIcon from 'lucide-solid/icons/link';
import MinusIcon from 'lucide-solid/icons/minus';
import QuoteIcon from 'lucide-solid/icons/quote';
import RedoIcon from 'lucide-solid/icons/redo-2';
import TableIcon from 'lucide-solid/icons/table';
import TableHeaderIcon from 'lucide-solid/icons/table-properties';
import TrashIcon from 'lucide-solid/icons/trash';
import UndoIcon from 'lucide-solid/icons/undo-2';
import { For, Show } from 'solid-js';
import { headerRowOn, runTableAction } from '@/document/editor/media.commands';
import CompactActions from './components/CompactActions/CompactActions';
import {
  FORMAT_GROUPS,
  MARK_ITEMS,
  type ToolbarItem,
} from './EditorToolbar.constants';
import { useEditorToolbar } from './EditorToolbar.hooks';
import styles from './EditorToolbar.module.css';

type Props = {
  /** El editor del documento; sin él (todavía cargando) los botones no hacen nada. */
  editor: Editor | undefined;
  /** Insertar una cita de la bibliografía en el cursor; sin esto no hay botón de cita. */
  onCite?: () => void;
  /** Poner o editar un enlace en el texto; sin esto no hay botón de enlace. */
  onLink?: () => void;
  /** Mencionar a una persona del espacio; sin esto no hay botón de mención. */
  onMention?: () => void;
  /** Subir e insertar una imagen en el cursor; sin esto no hay botón de imagen. */
  onImage?: () => void;
  /** Insertar una tabla, o editar la del cursor; sin esto no hay botón de tabla. */
  onTable?: () => void;
};

/** Formato del documento: solo lo que el documento admite. Solo íconos; el nombre sale en el tooltip. */
export default function EditorToolbar(props: Props) {
  const toolbar = useEditorToolbar(() => props.editor);

  /** Activo donde está el cursor; sin `undefined` para los que no se encienden. */
  const pressedOf = (item: ToolbarItem) => {
    if (item.active) return toolbar.matches(item.active);
    return item.name ? toolbar.isActive(item.name, item.attrs) : undefined;
  };

  const itemButton = (item: ToolbarItem) => (
    <IconButton
      keepFocus
      label={item.label}
      tooltip={item.title}
      icon={item.icon}
      pressed={pressedOf(item)}
      disabled={!props.editor}
      onClick={() => toolbar.press(item)}
    />
  );

  return (
    <div class={styles.bar} role="toolbar" aria-label="Formato">
      <div class={styles.group}>
        <IconButton
          keepFocus
          label="Deshacer"
          icon={UndoIcon}
          disabled={!toolbar.can('undo')}
          onClick={() => toolbar.run((chain) => chain.undo())}
        />
        <IconButton
          keepFocus
          label="Rehacer"
          icon={RedoIcon}
          disabled={!toolbar.can('redo')}
          onClick={() => toolbar.run((chain) => chain.redo())}
        />
      </div>
      <div class={styles.group}>
        <For each={MARK_ITEMS}>{itemButton}</For>
      </div>
      <For each={FORMAT_GROUPS}>
        {(group, index) => (
          <div class={`${styles.group} ${styles.wide}`}>
            <For each={group}>{itemButton}</For>
            <Show when={index() === FORMAT_GROUPS.length - 1 && props.onLink}>
              {(link) => (
                <IconButton
                  keepFocus
                  label="Enlace"
                  tooltip="Enlace: lleva a una página, un correo o un documento"
                  icon={LinkIcon}
                  pressed={toolbar.isActive('link')}
                  disabled={!props.editor}
                  onClick={link()}
                />
              )}
            </Show>
            <Show
              when={index() === FORMAT_GROUPS.length - 1 && props.onMention}
            >
              {(mention) => (
                <IconButton
                  keepFocus
                  label="Mencionar"
                  tooltip="Mencionar: una persona del espacio; al tocarla se ve su tarjeta"
                  icon={AtSignIcon}
                  disabled={!props.editor}
                  onClick={mention()}
                />
              )}
            </Show>
            <Show when={index() === FORMAT_GROUPS.length - 1 && props.onImage}>
              {(image) => (
                <IconButton
                  keepFocus
                  label="Imagen"
                  tooltip="Imagen: sube una imagen y la pone en el cursor"
                  icon={ImageIcon}
                  pressed={toolbar.isActive('documentImage')}
                  disabled={!props.editor}
                  onClick={image()}
                />
              )}
            </Show>
            <Show when={index() === FORMAT_GROUPS.length - 1 && props.onTable}>
              {(table) => (
                <IconButton
                  keepFocus
                  label="Tabla"
                  tooltip="Tabla: inserta una, o edita la del cursor"
                  icon={TableIcon}
                  pressed={toolbar.isActive('table')}
                  disabled={!props.editor}
                  onClick={table()}
                />
              )}
            </Show>
            <Show when={index() === FORMAT_GROUPS.length - 1 && props.onCite}>
              {(cite) => (
                <IconButton
                  keepFocus
                  label="Cita"
                  tooltip="Cita: agrega una referencia de la bibliografía en el cursor"
                  icon={QuoteIcon}
                  pressed={toolbar.isActive('citation')}
                  disabled={!props.editor}
                  onClick={cite()}
                />
              )}
            </Show>
          </div>
        )}
      </For>
      <Show when={toolbar.isActive('table')}>
        <div class={`${styles.group} ${styles.wide}`}>
          <IconButton
            keepFocus
            label="Fila de encabezado"
            tooltip="Encabezado: la primera fila de la tabla como títulos de columna"
            icon={TableHeaderIcon}
            pressed={toolbar.matches(headerRowOn)}
            onClick={() =>
              props.editor && runTableAction(props.editor, 'toggleHeader')
            }
          />
          <IconButton
            keepFocus
            label="Agregar fila"
            tooltip="Agregar fila debajo"
            icon={RowsPlusIcon}
            onClick={() =>
              props.editor && runTableAction(props.editor, 'addRow')
            }
          />
          <IconButton
            keepFocus
            label="Agregar columna"
            tooltip="Agregar columna a la derecha"
            icon={ColumnsIcon}
            onClick={() =>
              props.editor && runTableAction(props.editor, 'addColumn')
            }
          />
          <IconButton
            keepFocus
            label="Quitar fila"
            tooltip="Quitar la fila del cursor"
            icon={MinusIcon}
            onClick={() =>
              props.editor && runTableAction(props.editor, 'deleteRow')
            }
          />
          <IconButton
            keepFocus
            label="Quitar columna"
            tooltip="Quitar la columna del cursor"
            icon={MinusIcon}
            onClick={() =>
              props.editor && runTableAction(props.editor, 'deleteColumn')
            }
          />
          <IconButton
            keepFocus
            label="Borrar tabla"
            tooltip="Borrar la tabla entera"
            icon={TrashIcon}
            onClick={() =>
              props.editor && runTableAction(props.editor, 'deleteTable')
            }
          />
        </div>
      </Show>
      <CompactActions
        class={styles.compact}
        editor={props.editor}
        current={toolbar.style()}
        onLink={props.onLink}
        onMention={props.onMention}
        onCite={props.onCite}
        onImage={props.onImage}
        onTable={props.onTable}
      />
    </div>
  );
}
