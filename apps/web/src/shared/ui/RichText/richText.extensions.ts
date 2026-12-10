import {
  DESCRIPTION_HEADING_LEVELS,
  isSafeLinkUrl,
} from '@colaboradocs/review-core';
import Bold from '@tiptap/extension-bold';
import Document from '@tiptap/extension-document';
import HardBreak from '@tiptap/extension-hard-break';
import Heading from '@tiptap/extension-heading';
import Italic from '@tiptap/extension-italic';
import Link from '@tiptap/extension-link';
import { BulletList, ListItem, OrderedList } from '@tiptap/extension-list';
import Paragraph from '@tiptap/extension-paragraph';
import Text from '@tiptap/extension-text';
import { UndoRedo } from '@tiptap/extensions';

/** El editor básico: solo lo que `review-core` admite en una descripción (encabezados, negrita, cursiva, enlaces, listas). */
export const createRichTextExtensions = () => [
  Document,
  Paragraph,
  Text,
  Bold,
  Italic,
  // Solo `href`: la descripción no guarda ni `target` ni `rel`.
  Link.configure({
    openOnClick: false,
    autolink: false,
    linkOnPaste: false,
    HTMLAttributes: { target: null, rel: null, class: null },
    isAllowedUri: (url) => isSafeLinkUrl(url),
  }),
  HardBreak,
  Heading.configure({ levels: [...DESCRIPTION_HEADING_LEVELS] }),
  BulletList,
  OrderedList,
  ListItem,
  UndoRedo,
];
