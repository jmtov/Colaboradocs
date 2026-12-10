import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { docxToDocument, htmlToDocument } from './docx.utils';

const fixture = fileURLToPath(
  new URL('./fixtures/reglamento.docx', import.meta.url),
);

describe('docxToDocument', () => {
  it('lee un .docx: Título 1 = título, Título 2 = secciones, Título 3 = grupos', async () => {
    const doc = await docxToDocument({ path: fixture }, { id: 'reglamento' });
    expect(doc.title).toBe('Reglamento de ejemplo');
    expect(doc.sections.map((s) => s.title)).toEqual([
      'Introducción',
      'Decisiones',
    ]);
    expect(doc.sections[0]?.html).toContain('<h3>Qué es</h3>');
    expect(doc.sections[0]?.html).toContain('<p>Otro párrafo.</p>');
  });

  it('conserva las tablas', async () => {
    const doc = await docxToDocument({ path: fixture }, { id: 'reglamento' });
    expect(doc.sections[1]?.html).toContain('<table>');
    expect(doc.sections[1]?.html).toContain('Moderación');
    expect(doc.sections[1]?.html).toContain('Ana');
  });

  it('las celdas con listas pasan a párrafos', () => {
    const doc = htmlToDocument(
      '<h1>Uno</h1><table><tr><td colspan="2"><ul><li>a</li><li>b</li></ul></td></tr></table>',
      { id: 'x', title: 'Mi doc' },
    );
    const html = doc.sections[0]?.html ?? '';
    expect(html).toContain('<td><p>a</p><p>b</p></td>');
    expect(html).not.toContain('<ul>');
  });

  it('las imágenes se quitan y se avisa', () => {
    const doc = htmlToDocument('<h1>Uno</h1><p>a</p><img src="data:x">', {
      id: 'x',
      title: 'Mi doc',
    });
    expect(doc.sections[0]?.html).not.toContain('<img');
    expect(doc.warnings.join(' ')).toContain('imagen');
  });
});

describe('imágenes de un .docx', () => {
  const withImage = fileURLToPath(
    new URL('./fixtures/con-imagen.docx', import.meta.url),
  );

  it('las sube como adjuntos y deja su dirección y su texto alternativo', async () => {
    const uploaded: { contentType: string; size: number }[] = [];
    const doc = await docxToDocument(
      { path: withImage },
      { id: 'x', title: 'Con imagen' },
      {
        uploadImage: async (image) => {
          uploaded.push({
            contentType: image.contentType,
            size: image.data.byteLength,
          });
          return '/api/images/0a1b2c3d-4e5f';
        },
      },
    );
    expect(uploaded).toHaveLength(1);
    expect(uploaded[0]?.contentType).toBe('image/png');
    const html = doc.sections[0]?.html ?? '';
    expect(html).toContain(
      '<img src="/api/images/0a1b2c3d-4e5f" alt="Un punto">',
    );
    expect(html).not.toContain('<p><img');
    expect(doc.warnings.join(' ')).not.toContain('imagen');
  });

  it('sin subidor, o si falla, se quita y se avisa', async () => {
    const without = await docxToDocument(
      { path: withImage },
      { id: 'x', title: 'Con imagen' },
    );
    expect(without.sections[0]?.html).not.toContain('<img');
    expect(without.warnings.join(' ')).toContain('imagen');
    const failing = await docxToDocument(
      { path: withImage },
      { id: 'x', title: 'Con imagen' },
      { uploadImage: async () => null },
    );
    expect(failing.sections[0]?.html).not.toContain('<img');
    expect(failing.warnings.join(' ')).toContain('imagen');
  });
});

describe('htmlToDocument', () => {
  it('sin Título 2, cada Título 1 es una sección', () => {
    const doc = htmlToDocument('<h1>Uno</h1><p>a</p><h1>Dos</h1><p>b</p>', {
      id: 'x',
      title: 'Mi doc',
    });
    expect(doc.sections.map((s) => s.title)).toEqual(['Uno', 'Dos']);
    expect(doc.title).toBe('Mi doc');
    expect(doc.warnings.join(' ')).toContain('Título 1');
  });

  it('sin títulos avisa cómo arreglarlo', () => {
    const doc = htmlToDocument('<p>solo texto</p>', { id: 'x' });
    expect(doc.sections).toHaveLength(0);
    expect(doc.warnings.join(' ')).toContain('Título 2');
  });

  it('quita las imágenes y lo avisa', () => {
    const doc = htmlToDocument('<h2>A</h2><p>x</p><img src="data:abc">', {
      id: 'x',
    });
    expect(doc.sections[0]?.html).not.toContain('<img');
    expect(doc.warnings.join(' ')).toContain('imagen');
  });
});
