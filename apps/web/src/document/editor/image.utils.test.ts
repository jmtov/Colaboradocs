import { describe, expect, it } from 'vitest';
import { fitSize } from './image.utils';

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
