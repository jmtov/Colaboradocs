// @vitest-environment happy-dom
import {
  type DocumentContent,
  documentBlocks,
  normalizeBlockText,
  sanitizeSectionHtml,
} from '@colaboradocs/review-core';
import { describe, expect, it } from 'vitest';
import { buildProse } from './buildProse';

const CASES: Record<string, string> = {
  párrafos:
    '<p>Uno <strong>dos</strong></p><p></p><p>Uno <strong>dos</strong></p>',
  nota: '<p><strong>Para qué sirve</strong> esto.</p><p>Sí cuenta</p>',
  listas: '<ul><li>a<ul><li>b</li></ul></li><li><p>c</p></li></ul>',
  definiciones: '<dl><dt>Término</dt><dd>Definición</dd></dl>',
  código: '<pre>x &lt; 1\n  y &amp; z</pre>',
  cita: '<blockquote><p>Dicho</p></blockquote>',
  tabla:
    '<table><thead><tr><th>A</th><th>B</th></tr></thead><tbody><tr><td><p>1</p></td><td> 2 </td></tr></tbody></table>',
  entidades:
    '<p>&quot;a&quot;&nbsp;&#39;b&#x27; <br> <a href="/x?a=1&amp;b=>2">c</a> 3 < 4</p>',
};

function fromDom(html: string): [string, string][] {
  const root = buildProse(html, { sectionId: 's-1', reviewable: true });
  return [...root.querySelectorAll('[data-block-id]')].map((element) => [
    element.getAttribute('data-block-id') ?? '',
    normalizeBlockText(
      element.tagName === 'TR'
        ? [...element.children]
            .map((cell) => (cell.textContent ?? '').trim())
            .join(' · ')
        : (element.textContent ?? ''),
    ),
  ]);
}

describe('documentBlocks da los mismos bloques que la página', () => {
  it.each(Object.entries(CASES))('%s', (_name, raw) => {
    const html = sanitizeSectionHtml(raw);
    const content = {
      sections: [{ id: 's-1', html }],
    } as DocumentContent;
    const expected = fromDom(html);
    expect(expected.length).toBeGreaterThan(0);
    expect([...documentBlocks(content)]).toEqual(expected);
  });
});
