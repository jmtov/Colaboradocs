import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { LABEL_COLORS } from '@colaboradocs/review-core';
import { describe, expect, it } from 'vitest';
import { LABEL_ICONS } from './label.constants';

const css = readFileSync(join(import.meta.dirname, '../index.css'), 'utf8');

describe('colores e iconos de las etiquetas', () => {
  it('index.css trae cada color de LABEL_COLORS, claro y oscuro, tal cual', () => {
    for (const color of LABEL_COLORS) {
      expect(css).toMatch(
        new RegExp(
          `\\[data-label-color="${color.id}"\\]\\s*\\{[^}]*--label-light:\\s*${color.light};[^}]*--label-dark:\\s*${color.dark};`,
        ),
      );
    }
  });

  it('cada icono del registro tiene nombre y componente, y un nombre válido para el servidor', () => {
    for (const [id, entry] of Object.entries(LABEL_ICONS)) {
      expect(id).toMatch(/^[a-z0-9-]{1,40}$/);
      expect(entry.name).not.toBe('');
      expect(entry.icon).toBeTypeOf('function');
    }
  });
});
