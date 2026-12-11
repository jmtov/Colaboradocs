import { isSafeLinkUrl } from '@colaboradocs/review-core';
import Blockquote from '@tiptap/extension-blockquote';
import Bold from '@tiptap/extension-bold';
import CodeBlock from '@tiptap/extension-code-block';
import Document from '@tiptap/extension-document';
import HardBreak from '@tiptap/extension-hard-break';
import Heading from '@tiptap/extension-heading';
import Italic from '@tiptap/extension-italic';
import Link from '@tiptap/extension-link';
import { BulletList, ListItem, OrderedList } from '@tiptap/extension-list';
import Paragraph from '@tiptap/extension-paragraph';
import Text from '@tiptap/extension-text';
import { UndoRedo } from '@tiptap/extensions';
import {
  DocumentImage,
  LandingParagraph,
  TableMenuButton,
  tableExtensions,
} from './editor.media';
import {
  Citation,
  DefinitionDescription,
  DefinitionList,
  DefinitionTerm,
} from './editor.nodes';
import { PersonMarks } from './editor.people';
import { NoteStyle, SectionTitle } from './editor.sections';

/**
 * Una viñeta del formato es un solo texto (con listas anidadas debajo, si
 * hay): con dos párrafos saldría como `<li><p>…</p><p>…</p></li>`, que el
 * documento no tiene y rompe sus bloques.
 */
const SingleParagraphListItem = ListItem.extend({
  content: 'paragraph (bulletList | orderedList)*',
});

/**
 * El documento entero en un solo editor: una o más secciones, cada una con su
 * título (`sectionTitle`) y su cuerpo. Siempre empieza con un título.
 */
const SectionsDocument = Document.extend({
  content: '(sectionTitle block*)+',
});

/**
 * El schema del editor: solo lo que el formato del documento admite
 * (`p, ul, ol, li, strong, em, a, br, h3-h5, dl, dt, dd, pre, blockquote, img, table`) más el título de sección.
 * Lo que no está aquí no se puede escribir ni pegar.
 */
export const createExtensions = (
  options: {
    onSettings?: (id: string) => void;
    onEditCitation?: (pos: number, text: string) => void;
    getPeople?: () => Record<string, string>;
    onEditPerson?: (key: string, name: string) => void;
    /** La dirección `blob:` de una imagen adjunta (pide sesión); sin esto no se dibuja. */
    loadImage?: (src: string) => Promise<string>;
    /** Se llama al tocar el botón de ajustes de la tabla del cursor. */
    onEditTable?: () => void;
  } = {},
) => [
  SectionsDocument,
  SectionTitle.configure({ onSettings: options.onSettings }),
  NoteStyle,
  Paragraph,
  Text,
  Bold,
  Italic,
  // Solo `href`: el documento no guarda ni `target` ni `rel` (los pone la página al mostrarlo).
  Link.configure({
    openOnClick: false,
    autolink: false,
    linkOnPaste: false,
    HTMLAttributes: { target: null, rel: null, class: null },
    isAllowedUri: (url) => isSafeLinkUrl(url),
  }),
  HardBreak,
  // Sin lenguaje: el documento guarda solo `<pre>` con el texto.
  CodeBlock.configure({
    defaultLanguage: null,
    HTMLAttributes: { class: null },
  }),
  Blockquote,
  Heading.configure({ levels: [3, 4, 5] }),
  BulletList,
  OrderedList,
  SingleParagraphListItem,
  DefinitionList,
  DefinitionTerm,
  DefinitionDescription,
  Citation.configure({ onEdit: options.onEditCitation }),
  DocumentImage.configure({ loadImage: options.loadImage }),
  ...tableExtensions,
  LandingParagraph,
  TableMenuButton.configure({ onEdit: options.onEditTable }),
  UndoRedo,
  PersonMarks.configure({
    getPeople: options.getPeople,
    onEdit: options.onEditPerson,
  }),
];

/** El schema sin botón de ajustes (para convertir y probar sin interfaz). */
export const editorExtensions = createExtensions();
