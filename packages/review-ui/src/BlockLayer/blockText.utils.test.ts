// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import { blockTextOf } from './blockText.utils';

const block = (tag: string, html: string) => {
  const element = document.createElement(tag);
  element.innerHTML = html;
  return element;
};

describe('blockTextOf', () => {
  it('no incluye las pastillas montadas en el bloque', () => {
    const p = block('p', 'Quién va.<div data-block-addon>1 hilo</div>');
    expect(blockTextOf(p)).toBe('Quién va.');
    expect(p.textContent).toBe('Quién va.1 hilo');
  });

  it('separa las celdas de una fila, también sin sus pastillas', () => {
    const row = block('tr', '');
    row.append(
      block('td', 'Uno'),
      block('td', 'Dos<span data-block-addon>✓ 2</span>'),
    );
    expect(blockTextOf(row)).toBe('Uno · Dos');
  });
});
