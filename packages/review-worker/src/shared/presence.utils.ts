import type {
  LiveStatus,
  OnlinePerson,
  PresenceEvent,
  PresentPerson,
} from '@colaboradocs/review-core';

/** Sin latido ni mensaje en este rato, la conexión se da por muerta (el cliente late cada 30 s). */
const STALE_MS = 75_000;

/** Lo que cada conexión lleva consigo (sobrevive a la hibernación). */
export type Connection = {
  person: PresentPerson;
  documentId: string | null;
  away: boolean;
  listening: boolean;
  seenAt: number;
};

export function newConnection(person: PresentPerson, now: number): Connection {
  return {
    person,
    documentId: null,
    away: false,
    listening: false,
    seenAt: now,
  };
}

/** La conexión tras un mensaje del cliente; null si el mensaje no se entiende. */
export function applyStatus(
  connection: Connection,
  message: string,
  now: number,
): Connection | null {
  let status: Partial<LiveStatus> | null;
  try {
    status = JSON.parse(message) as Partial<LiveStatus> | null;
  } catch {
    return null;
  }
  if (status?.type === 'view') {
    const { documentId, away } = status;
    return {
      ...connection,
      documentId: typeof documentId === 'string' ? documentId : null,
      away: away === true,
      seenAt: now,
    };
  }
  if (status?.type === 'listening' && connection.person.isAgent) {
    return {
      ...connection,
      listening: status.listening === true,
      seenAt: now,
    };
  }
  return null;
}

export function isPresent(connection: Connection, now: number): boolean {
  if (now - connection.seenAt > STALE_MS) return false;
  return connection.person.isAgent ? connection.listening : !connection.away;
}

/** Lo que ve quien está en `viewer`: los demás, una vez cada uno, con lo que tienen abierto. */
export function presenceFor(
  viewer: Connection,
  present: Connection[],
): PresenceEvent {
  const online = new Map<string, OnlinePerson>();
  for (const { person, documentId } of present) {
    if (person.id === viewer.person.id) continue;
    const entry = online.get(person.id) ?? { ...person, documentIds: [] };
    if (documentId !== null && !entry.documentIds.includes(documentId)) {
      entry.documentIds.push(documentId);
    }
    online.set(person.id, entry);
  }
  return {
    type: 'presence',
    online: [...online.values()].sort((a, b) => a.name.localeCompare(b.name)),
  };
}
