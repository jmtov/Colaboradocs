import { MAX_SVG_BYTES } from '@colaboradocs/review-core';
import { describe, expect, it } from 'vitest';
import { fitSize, isSvg, readSvg } from './image.utils';

describe('fitSize', () => {
  it('reduce por el lado mayor y conserva la proporción', () => {
    expect(fitSize(3200, 1600)).toEqual({ width: 1600, height: 800 });
    expect(fitSize(1000, 4000, 2000)).toEqual({ width: 500, height: 2000 });
  });
  it('no agranda una imagen que ya cabe', () => {
    expect(fitSize(800, 600)).toEqual({ width: 800, height: 600 });
  });
  it('nunca queda en cero', () => {
    expect(fitSize(1, 100000)).toEqual({ width: 1, height: 1600 });
  });
});

describe('SVG', () => {
  it('se reconoce por su tipo o su extensión y se sube sin tocar', async () => {
    const svg = new File(['<svg></svg>'], 'esquema.svg', { type: '' });
    expect(isSvg(svg)).toBe(true);
    expect(isSvg(new File(['x'], 'foto.png', { type: 'image/png' }))).toBe(
      false,
    );
    const read = await readSvg(svg);
    expect(read?.type).toBe('image/svg+xml');
    expect(await read?.text()).toBe('<svg></svg>');
  });
  it('no pasa del tope', async () => {
    expect(
      await readSvg(new Blob([new Uint8Array(MAX_SVG_BYTES + 1)])),
    ).toBeNull();
  });
});
