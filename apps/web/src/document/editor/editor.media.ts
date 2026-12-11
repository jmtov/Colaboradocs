import { isDocumentImageSrc } from '@colaboradocs/review-core';
import { Extension, mergeAttributes, Node } from '@tiptap/core';
import {
  Table,
  TableCell,
  TableHeader,
  TableRow,
} from '@tiptap/extension-table';
import { Plugin, PluginKey } from '@tiptap/pm/state';

/**
 * Imágenes y tablas del documento. Ambas son de forma simple a propósito: lo que la página no
 * dibuja no se puede escribir.
 */

/**
 * Una imagen adjunta: un bloque con su `src` (`/api/images/<id>`, nunca una URL externa) y su
 * texto alternativo. Las imágenes piden sesión, así que en pantalla se cargan con `loadImage`
 * (una dirección `blob:`) y el HTML guardado conserva solo el `src` del adjunto.
 */
export const DocumentImage = Node.create({
  name: 'documentImage',
  group: 'block',
  atom: true,
  draggable: true,
  selectable: true,
  addOptions: () => ({
    /** La dirección `blob:` con la que mostrar el adjunto `src`. */
    loadImage: undefined as ((src: string) => Promise<string>) | undefined,
  }),
  addAttributes: () => ({
    src: { default: '' },
    alt: { default: '' },
  }),
  parseHTML: () => [
    {
      tag: 'img[src]',
      getAttrs: (element) =>
        isDocumentImageSrc(element.getAttribute('src') ?? '')
          ? {
              src: element.getAttribute('src'),
              alt: element.getAttribute('alt') ?? '',
            }
          : false,
    },
  ],
  renderHTML: ({ HTMLAttributes }) => [
    'img',
    mergeAttributes({ src: HTMLAttributes.src, alt: HTMLAttributes.alt ?? '' }),
  ],
  addNodeView() {
    const { loadImage } = this.options;
    return ({ node }) => {
      const dom = document.createElement('img');
      dom.alt = node.attrs.alt as string;
      dom.dataset.documentImage = '';
      const src = node.attrs.src as string;
      if (loadImage) {
        void loadImage(src).then(
          (url) => {
            dom.src = url;
          },
          () => {
            dom.dataset.broken = '';
          },
        );
      }
      return {
        dom,
        update: (updated) => {
          if (updated.type.name !== 'documentImage') return false;
          if (updated.attrs.src !== src) return false;
          dom.alt = updated.attrs.alt as string;
          return true;
        },
      };
    };
  },
});

/**
 * Tabla simple: una fila de encabezado opcional, celdas de texto (uno o más párrafos) sin
 * celdas combinadas ni listas dentro. `colspan` y `rowspan` quedan en 1 (la librería los necesita)
 * y el limpiador del documento los quita al guardar.
 */
const SimpleCell = TableCell.extend({ content: 'paragraph+' });
const SimpleHeader = TableHeader.extend({ content: 'paragraph+' });

export const tableExtensions = [
  Table.configure({ resizable: false }),
  TableRow,
  SimpleHeader,
  SimpleCell,
];

/** El ícono de ajustes (líneas con deslizadores), como el de la sección. */
const SETTINGS_ICON =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="21" x2="14" y1="4" y2="4"/><line x1="10" x2="3" y1="4" y2="4"/><line x1="21" x2="12" y1="12" y2="12"/><line x1="8" x2="3" y1="12" y2="12"/><line x1="21" x2="16" y1="20" y2="20"/><line x1="12" x2="3" y1="20" y2="20"/><line x1="14" x2="14" y1="2" y2="6"/><line x1="8" x2="8" y1="10" y2="14"/><line x1="16" x2="16" y1="18" y2="22"/></svg>';

/**
 * Un botón de ajustes en la esquina superior derecha de la tabla donde está el cursor: abre el
 * menú de la tabla (`onEdit`). No es parte del documento: vive fuera del contenido, en el
 * contenedor del editor, y se oculta cuando el cursor sale de la tabla.
 */
export const TableMenuButton = Extension.create({
  name: 'tableMenuButton',
  addOptions: () => ({
    onEdit: undefined as (() => void) | undefined,
  }),
  addProseMirrorPlugins() {
    const { onEdit } = this.options;
    if (!onEdit) return [];
    return [
      new Plugin({
        view: (view) => {
          const host = view.dom.parentElement;
          const button = document.createElement('button');
          button.type = 'button';
          button.hidden = true;
          button.dataset.tableMenu = '';
          button.title = 'Configurar la tabla';
          button.setAttribute('aria-label', 'Configurar la tabla');
          button.innerHTML = SETTINGS_ICON;
          // No le quita el cursor a la tabla: el menú actúa sobre donde está.
          button.addEventListener('mousedown', (event) =>
            event.preventDefault(),
          );
          button.addEventListener('click', onEdit);
          host?.appendChild(button);

          const place = () => {
            const { $from } = view.state.selection;
            let table: HTMLElement | null = null;
            for (let depth = $from.depth; depth > 0; depth--) {
              if ($from.node(depth).type.name === 'table') {
                const dom = view.nodeDOM($from.before(depth));
                if (dom instanceof HTMLElement) table = dom;
                break;
              }
            }
            if (!table || !host) {
              button.hidden = true;
              return;
            }
            const box = table.getBoundingClientRect();
            const base = host.getBoundingClientRect();
            button.hidden = false;
            button.style.top = `${box.top - base.top - button.offsetHeight - 2}px`;
            button.style.left = `${box.right - base.left - button.offsetWidth}px`;
          };
          place();
          return { update: place, destroy: () => button.remove() };
        },
      }),
    ];
  },
});

const NEEDS_LANDING = new Set([
  'table',
  'documentImage',
  'codeBlock',
  'blockquote',
]);

/**
 * Una tabla, una imagen, un bloque de código o una cita no admiten cursor a su lado: si va al final de una sección (o del
 * documento), no habría dónde seguir escribiendo. Se les deja un párrafo vacío después; no se
 * guarda (los párrafos vacíos se descartan al convertir) y se vuelve a poner al abrir.
 */
export const LandingParagraph = Extension.create({
  name: 'landingParagraph',
  addProseMirrorPlugins() {
    return [
      new Plugin({
        key: new PluginKey('landingParagraph'),
        appendTransaction: (_transactions, _old, state) => {
          const { doc, schema, tr } = state;
          const paragraph = schema.nodes.paragraph;
          if (!paragraph) return null;
          const inserts: number[] = [];
          doc.forEach((node, offset, index) => {
            if (!NEEDS_LANDING.has(node.type.name)) return;
            const next = doc.maybeChild(index + 1);
            if (!next || next.type.name === 'sectionTitle') {
              inserts.push(offset + node.nodeSize);
            }
          });
          if (inserts.length === 0) return null;
          for (const pos of inserts.reverse()) {
            tr.insert(pos, paragraph.create());
          }
          return tr;
        },
      }),
    ];
  },
});
