import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import {
  ALLOWED_HTML_TAGS,
  DOCUMENT_KINDS,
  MAX_SECTIONS,
  sanitizeSectionHtml,
  validateDocument,
} from '@colaboradocs/review-core';
import { describe, expect, it } from 'vitest';
import { buildFormatGuide, GUIDE_HTML_TAGS } from './format-guide.utils';

const exampleJson = readFileSync(
  fileURLToPath(new URL('../../../documents/example.json', import.meta.url)),
  'utf8',
);

describe('buildFormatGuide', () => {
  const guide = buildFormatGuide(exampleJson);

  it('trae el ejemplo completo en un bloque json que la página acepta', () => {
    const match = /```json\n([\s\S]*?)\n```/.exec(guide);
    expect(match).not.toBeNull();
    const embedded = JSON.parse(match?.[1] ?? 'null');
    expect(embedded).toEqual(JSON.parse(exampleJson));
    expect(validateDocument(embedded).ok).toBe(true);
  });

  it('lista cada etiqueta que la página conserva, y solo esas', () => {
    for (const tag of GUIDE_HTML_TAGS) {
      expect(guide).toContain(`\`${tag}\``);
      const open = tag === 'a' ? '<a href="https://x.co">' : `<${tag}>`;
      expect(sanitizeSectionHtml(`${open}x</${tag}>`)).toContain(open);
    }
    expect(sanitizeSectionHtml('<span>x</span>')).toBe('x');
    expect(
      ALLOWED_HTML_TAGS.filter(
        (tag) => !(GUIDE_HTML_TAGS as readonly string[]).includes(tag),
      ),
    ).toEqual(['img']);
  });

  it('documenta type, owner y attendees con los tipos reales', () => {
    for (const word of ['type', 'owner', 'attendees']) {
      expect(guide).toContain(`\`${word}\``);
    }
    for (const kind of DOCUMENT_KINDS) expect(guide).toContain(`\`${kind}\``);
  });

  it('usa los límites reales de la validación', () => {
    expect(guide).toContain(`hasta ${MAX_SECTIONS}`);
  });

  it('le dice a Claude qué hacer y cómo se sube', () => {
    expect(guide).toContain('**Para Claude:**');
    expect(guide).toContain('Subir documento');
  });
});
