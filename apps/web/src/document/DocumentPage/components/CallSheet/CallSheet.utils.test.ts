import { describe, expect, it } from 'vitest';
import { buildCallUrl } from './CallSheet.utils';

describe('buildCallUrl', () => {
  it('pone el nombre como JSON en el fragmento y no abre la app', () => {
    const url = new URL(
      buildCallUrl('https://meet.jit.si/sala', 'Ana "la jefa"'),
    );
    const params = new URLSearchParams(url.hash.slice(1));
    expect(url.origin + url.pathname).toBe('https://meet.jit.si/sala');
    expect(JSON.parse(params.get('userInfo.displayName') ?? '')).toBe(
      'Ana "la jefa"',
    );
    expect(params.get('config.disableDeepLinking')).toBe('true');
  });
});
