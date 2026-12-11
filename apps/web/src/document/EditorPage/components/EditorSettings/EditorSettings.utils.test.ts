import { describe, expect, it } from 'vitest';
import { editorsSummary } from './EditorSettings.utils';

describe('editorsSummary', () => {
  it('sin nadie más, lo dice; con gente, la cuenta en singular o plural', () => {
    const person = { id: 'a', name: 'Ana', avatarAt: null };
    expect(editorsSummary({ people: [], labelIds: [] })).toBe(
      'Solo admins y quien lo creó',
    );
    expect(editorsSummary({ people: [person], labelIds: ['x'] })).toBe(
      '1 persona y 1 etiqueta',
    );
    expect(editorsSummary({ people: [person, person], labelIds: [] })).toBe(
      '2 personas',
    );
  });
});
