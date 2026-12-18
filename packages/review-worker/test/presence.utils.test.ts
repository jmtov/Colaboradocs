import type { PresentPerson } from '@colaboradocs/review-core';
import { describe, expect, it } from 'vitest';
import {
  applyStatus,
  type Connection,
  isPresent,
  newConnection,
  presenceFor,
} from '@/shared/presence.utils';

const person = (
  id: string,
  extra: Partial<PresentPerson> = {},
): PresentPerson => ({
  id,
  name: id,
  avatarAt: null,
  isAgent: false,
  ...extra,
});

const NOW = 1_000_000;
const view = (documentId: string | null, away = false) =>
  JSON.stringify({ type: 'view', documentId, away });

/** Lo que devuelve `applyStatus`, que en estas pruebas nunca debe ser null. */
function applied(connection: Connection, message: string, now = NOW) {
  const next = applyStatus(connection, message, now);
  if (!next) throw new Error('el mensaje no se aplicó');
  return next;
}

describe('newConnection', () => {
  it('nace sin documento, presente y sin escuchar', () => {
    expect(newConnection(person('ana'), NOW)).toEqual({
      person: person('ana'),
      documentId: null,
      away: false,
      listening: false,
      seenAt: NOW,
    });
  });
});

describe('applyStatus', () => {
  it('«view» guarda el documento abierto y si está en segundo plano, y renueva la hora', () => {
    const next = applied(
      newConnection(person('ana'), 0),
      view('mi-doc', true),
      NOW,
    );
    expect(next).toMatchObject({
      documentId: 'mi-doc',
      away: true,
      seenAt: NOW,
    });
  });

  it('«view» sin documento (la home) deja documentId en null; away solo vale si es true', () => {
    const next = applied(
      applied(newConnection(person('ana'), 0), view('mi-doc', true)),
      '{"type":"view","documentId":42,"away":"yes"}',
    );
    expect(next.documentId).toBeNull();
    expect(next.away).toBe(false);
  });

  it('«listening» lo acepta solo de un agente', () => {
    const message = '{"type":"listening","listening":true}';
    expect(
      applied(newConnection(person('bot', { isAgent: true }), 0), message),
    ).toMatchObject({ listening: true, seenAt: NOW });
    expect(
      applyStatus(newConnection(person('ana'), 0), message, NOW),
    ).toBeNull();
  });

  it('«listening» distinto de true apaga la escucha', () => {
    const agent = newConnection(person('bot', { isAgent: true }), 0);
    const on = applied(agent, '{"type":"listening","listening":true}');
    expect(
      applied(on, '{"type":"listening","listening":false}').listening,
    ).toBe(false);
  });

  it('lo que no se entiende devuelve null y no cambia nada', () => {
    const connection = newConnection(person('ana'), 0);
    for (const message of [
      'ping',
      '',
      '{',
      'null',
      '{"type":"otra-cosa"}',
      '{"documentId":"x"}',
    ]) {
      expect(applyStatus(connection, message, NOW), message).toBeNull();
    }
  });
});

describe('isPresent', () => {
  it('una persona cuenta mientras no esté en segundo plano', () => {
    const connection = newConnection(person('ana'), NOW);
    expect(isPresent(connection, NOW)).toBe(true);
    expect(isPresent({ ...connection, away: true }, NOW)).toBe(false);
  });

  it('un agente solo cuenta si hay una sesión suya escuchando', () => {
    const agent = newConnection(person('bot', { isAgent: true }), NOW);
    expect(isPresent(agent, NOW)).toBe(false);
    expect(isPresent({ ...agent, listening: true }, NOW)).toBe(true);
  });

  it('sin latido en 75 s la conexión se da por muerta; justo en el límite aún vale', () => {
    const connection = newConnection(person('ana'), NOW);
    expect(isPresent(connection, NOW + 75_000)).toBe(true);
    expect(isPresent(connection, NOW + 75_001)).toBe(false);
  });
});

describe('presenceFor', () => {
  const at = (id: string, documentId: string | null, extra = {}) => ({
    ...newConnection(person(id, extra), NOW),
    documentId,
  });

  it('no cuenta a quien mira', () => {
    const me = at('ana', 'a');
    expect(
      presenceFor(me, [me, at('luis', 'a')]).online.map((p) => p.id),
    ).toEqual(['luis']);
  });

  it('una persona con varias pestañas sale una vez, con cada documento una vez', () => {
    const online = presenceFor(at('ana', null), [
      at('luis', 'a'),
      at('luis', 'b'),
      at('luis', 'a'),
    ]).online;
    expect(online).toHaveLength(1);
    expect(online[0]?.documentIds).toEqual(['a', 'b']);
  });

  it('quien está en la home sale conectado, sin documentos', () => {
    const online = presenceFor(at('ana', null), [at('luis', null)]).online;
    expect(online[0]).toMatchObject({ id: 'luis', documentIds: [] });
  });

  it('va ordenada por nombre y lleva el tipo del aviso', () => {
    const result = presenceFor(at('yo', null), [
      at('Sara', null),
      at('Ana', null),
      at('Luis', null),
    ]);
    expect(result.type).toBe('presence');
    expect(result.online.map((p) => p.name)).toEqual(['Ana', 'Luis', 'Sara']);
  });

  it('sin nadie más, la lista va vacía', () => {
    const me = at('ana', 'a');
    expect(presenceFor(me, [me]).online).toEqual([]);
  });
});
