import type { PersonInput } from '@colaboradocs/review-core';
import type { DataCipher } from '@/event/data.crypto';
import { NEW_LINK_VERSION } from '@/event/link-version.constants';
import { newPersonStatements } from '@/event/person.queries';

type Approval = {
  eventId: string;
  signupId: string;
  /** La persona guardada que se eligió; sin ella se crea con `person`. */
  personId?: string;
  person: PersonInput;
  actorId: string;
  now: string;
  grantedAt: string;
};

/**
 * Pasa una inscripción a la lista de invitadxs. Va en un solo `batch` (una transacción) y todo depende
 * de que la inscripción siga pendiente: aprobarla dos veces a la vez no duplica a la persona. Dice si
 * fue esta llamada la que la aprobó.
 */
export async function approveSignup(
  db: D1Database,
  cipher: DataCipher,
  { eventId, signupId, personId, person, actorId, now, grantedAt }: Approval,
): Promise<boolean> {
  const created = personId
    ? null
    : await newPersonStatements(db, cipher, {
        person,
        reviewerId: null,
        actorId,
        now,
        grantedAt,
        signupId,
      });
  const results = await db.batch([
    ...(created?.statements ?? []),
    db
      .prepare(
        `INSERT INTO event_guests (event_id, person_id, invited_at, link_version)
         SELECT ?1, ?2, ?3, ${NEW_LINK_VERSION}
         WHERE EXISTS (SELECT 1 FROM event_signups WHERE id = ?4 AND event_id = ?1)
         ON CONFLICT (event_id, person_id) DO NOTHING`,
      )
      .bind(eventId, personId ?? created?.id, now, signupId),
    db
      .prepare('DELETE FROM event_signups WHERE id = ? AND event_id = ?')
      .bind(signupId, eventId),
  ]);
  return (results.at(-1)?.meta.changes ?? 0) > 0;
}
