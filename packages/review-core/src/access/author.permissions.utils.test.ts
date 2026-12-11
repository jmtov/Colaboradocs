import { describe, expect, it } from 'vitest';
import {
  canPublishAsAuthor,
  canStartDraft,
  canTouchDraft,
  isLimitedAuthor,
} from './author.permissions.utils';

const ana = { id: 'ana', isAdmin: false, isAgent: false };
const admin = { id: 'admin', isAdmin: true, isAgent: false };
const agent = { id: 'bot', isAdmin: false, isAgent: true };

describe('autor limitado', () => {
  it('es la persona común: ni admin ni agente', () => {
    expect(isLimitedAuthor(ana)).toBe(true);
    expect(isLimitedAuthor(admin)).toBe(false);
    expect(isLimitedAuthor(agent)).toBe(false);
  });

  it('toca solo los borradores que empezó; admin y agente, los que sus reglas permitan', () => {
    expect(canTouchDraft(ana, 'ana')).toBe(true);
    expect(canTouchDraft(ana, 'luis')).toBe(false);
    expect(canTouchDraft(ana, null)).toBe(false);
    expect(canTouchDraft(admin, 'luis')).toBe(true);
  });

  it('empieza borradores solo de ids libres', () => {
    expect(canStartDraft(ana, false)).toBe(true);
    expect(canStartDraft(ana, true)).toBe(false);
    expect(canStartDraft(admin, true)).toBe(true);
  });

  it('publica solo su borrador, de un documento nuevo y sin forzar', () => {
    const ok = { authorId: 'ana', documentExists: false, force: false };
    expect(canPublishAsAuthor(ana, ok)).toBe(true);
    expect(canPublishAsAuthor(ana, { ...ok, authorId: 'luis' })).toBe(false);
    expect(canPublishAsAuthor(ana, { ...ok, documentExists: true })).toBe(
      false,
    );
    expect(canPublishAsAuthor(ana, { ...ok, force: true })).toBe(false);
  });

  it('quien puede editar un documento publicado empieza, toca y publica su borrador (sin forzar)', () => {
    expect(canStartDraft(ana, true, true)).toBe(true);
    expect(canTouchDraft(ana, 'luis', true)).toBe(true);
    const ok = {
      authorId: 'luis',
      documentExists: true,
      force: false,
      canEditDocument: true,
    };
    expect(canPublishAsAuthor(ana, ok)).toBe(true);
    expect(canPublishAsAuthor(ana, { ...ok, canEditDocument: false })).toBe(
      false,
    );
    expect(canPublishAsAuthor(ana, { ...ok, force: true })).toBe(false);
  });
});
