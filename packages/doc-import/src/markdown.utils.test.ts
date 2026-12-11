import { describe, expect, it } from 'vitest';
import { markdownToDocument } from './markdown.utils';

const md = `# Mi reglamento

texto suelto que queda como introducción

## Introducción

Un párrafo con **negrita** y *cursiva*.

### Grupo

- uno
- dos

## Introducción

1. primero
2. segundo
`;

describe('markdownToDocument', () => {
  const doc = markdownToDocument(md, { id: 'reglamento' });

  it('toma el título del # y crea una sección por ##', () => {
    expect(doc.title).toBe('Mi reglamento');
    // La primera es lo que va antes del primer «## »: la sección inicial.
    expect(doc.sections.map((s) => s.num)).toEqual(['1', '2', '3']);
    expect(doc.sections[1]?.html).toContain('<strong>negrita</strong>');
    expect(doc.sections[1]?.html).toContain('<h3>Grupo</h3>');
    expect(doc.sections[1]?.html).toContain(
      '<ul><li>uno</li><li>dos</li></ul>',
    );
  });

  it('lo de antes del primer ## queda como sección «Introducción» y se avisa', () => {
    expect(doc.sections[0]?.title).toBe('Introducción');
    expect(doc.sections[0]?.html).toBe(
      '<p>texto suelto que queda como introducción</p>',
    );
    expect(doc.warnings.join(' ')).toContain('antes del primer');
  });

  it('deja ids únicos aunque se repita el título', () => {
    expect(doc.sections.map((s) => s.id)).toEqual([
      'introduccion',
      'introduccion-2',
      'introduccion-3',
    ]);
  });

  it('--title manda sobre el #', () => {
    expect(markdownToDocument(md, { id: 'x', title: 'Otro' }).title).toBe(
      'Otro',
    );
  });

  it('sin texto antes del primer ## no crea la sección inicial ni avisa', () => {
    const plain = markdownToDocument('# T\n\n## Uno\n\nhola\n', { id: 'x' });
    expect(plain.sections.map((s) => s.title)).toEqual(['Uno']);
    expect(plain.warnings).toEqual([]);
  });

  it('conserva los bloques de código con sus saltos de línea', () => {
    const doc = markdownToDocument(
      '## Semanal\n\n```\nEje: a\nHecho: b <x>\nSigue: c\n```\n\ndespués\n',
      { id: 'x' },
    );
    expect(doc.sections[0]?.html).toBe(
      '<pre>Eje: a\nHecho: b &lt;x&gt;\nSigue: c</pre><p>después</p>',
    );
  });

  it('conserva las citas', () => {
    const doc = markdownToDocument('## A\n\n> Estado: **propuesta**\n', {
      id: 'x',
    });
    expect(doc.sections[0]?.html).toBe(
      '<blockquote><p>Estado: <strong>propuesta</strong></p></blockquote>',
    );
  });

  it('un ## dentro de un bloque de código no abre sección', () => {
    const doc = markdownToDocument('## A\n\n```\n## no\n```\n', { id: 'x' });
    expect(doc.sections).toHaveLength(1);
  });

  it('ignora el frontmatter y usa su title si no hay #', () => {
    const doc = markdownToDocument(
      '---\ntitle: "Ciclo de trabajo"\nsidebar: x\n---\n\n## Uno\n\nhola\n',
      { id: 'x' },
    );
    expect(doc.title).toBe('Ciclo de trabajo');
    expect(doc.sections.map((s) => s.title)).toEqual(['Uno']);
    expect(doc.warnings).toEqual([]);
  });
});
