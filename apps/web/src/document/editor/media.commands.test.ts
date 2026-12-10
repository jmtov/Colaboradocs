// @vitest-environment happy-dom

import { Editor } from '@tiptap/core';
import { describe, expect, it } from 'vitest';
import { htmlToSections, sectionsToHtml } from './document.convert';
import { editorExtensions } from './editor.extensions';
import {
  headerRowOn,
  insertImage,
  insertTable,
  inTable,
  runTableAction,
} from './media.commands';

function open(html = '<p>Hola</p>') {
  const editor = new Editor({
    extensions: editorExtensions,
    content: sectionsToHtml([
      { id: 'x', num: '1', title: 'T', status: 'listo', html },
    ]),
  });
  const html_ = () => htmlToSections(editor.getHTML())[0]?.html ?? '';
  return { editor, html: html_ };
}

describe('imágenes y tablas', () => {
  it('inserta una imagen adjunta como bloque', () => {
    const { editor, html } = open();
    insertImage(editor, '/api/images/0a1b2c3d-4e5f', 'Un mapa');
    expect(html()).toContain(
      '<img src="/api/images/0a1b2c3d-4e5f" alt="Un mapa">',
    );
    editor.destroy();
  });

  it('inserta una tabla 3 × 3 con encabezado y la edita', () => {
    const { editor, html } = open();
    insertTable(editor);
    expect(inTable(editor)).toBe(true);
    expect((html().match(/<tr>/g) ?? []).length).toBe(3);
    expect((html().match(/<th>/g) ?? []).length).toBe(3);
    expect(headerRowOn(editor)).toBe(true);
    runTableAction(editor, 'toggleHeader');
    expect(headerRowOn(editor)).toBe(false);
    expect(html()).not.toContain('<th>');
    runTableAction(editor, 'toggleHeader');
    expect(headerRowOn(editor)).toBe(true);
    runTableAction(editor, 'addRow');
    expect((html().match(/<tr>/g) ?? []).length).toBe(4);
    runTableAction(editor, 'addColumn');
    expect((html().match(/<td>/g) ?? []).length).toBe(12);
    runTableAction(editor, 'deleteTable');
    expect(html()).not.toContain('<table>');
    editor.destroy();
  });

  it('deja un párrafo después de una tabla o imagen al final, para poder seguir escribiendo', () => {
    const { editor } = open();
    insertTable(editor);
    const last = () => editor.state.doc.lastChild?.type.name;
    expect(last()).toBe('paragraph');
    insertImage(editor, '/api/images/0a1b2c3d-4e5f', 'x');
    expect(last()).toBe('paragraph');
    editor.destroy();
  });
});
