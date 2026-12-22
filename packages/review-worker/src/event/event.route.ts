import {
  type EventDetail,
  type NewGuest,
  type PersonMatch,
  validateEventInput,
  validateGuestBatch,
  validateGuestPatch,
  validateMaterial,
  validateNewGuest,
  validatePersonInput,
} from '@colaboradocs/review-core';
import { type Context, Hono } from 'hono';
import { requireReviewer } from '@/access/auth.middleware';
import { resourceAccess, saveEditorsResponse } from '@/access/editors.handlers';
import { canEdit } from '@/access/editors.queries';
import { approveSignup } from '@/event/approve.queries';
import { createDataCipher } from '@/event/data.crypto';
import { eventToday } from '@/event/event.date.utils';
import {
  addGuest,
  addMaterial,
  deleteEvent,
  eventExists,
  findEvent,
  insertEvent,
  inviteFromEvent,
  isGuest,
  listEvents,
  materialExists,
  patchGuest,
  recordExport,
  removeGuest,
  removeMaterial,
  updateEvent,
} from '@/event/event.queries';
import {
  deletePerson,
  findPeopleByPhone,
  findPerson,
  findPersonIdOfReviewer,
  insertPerson,
  linkPerson,
  listCandidates,
  teamPersonIds,
  updatePerson,
} from '@/event/person.queries';
import {
  deleteSignup,
  findSignup,
  inviteToken,
  purgeSignups,
  revokeInvite,
  setSignupOpen,
} from '@/event/signup.queries';
import { ensureSlug, isSlugTaken } from '@/event/slug.queries';
import { auditStatements } from '@/shared/audit.queries';
import type { AppEnv } from '@/shared/env.types';
import { errorResponse, readJsonObject } from '@/shared/http.utils';
import { missingLabelIds } from '@/shared/label.queries';
import { invalidAssigneeIds } from '@/shared/label-role.queries';

/**
 * ¿Ve y marca este evento? Admins y quienes se agregaron como editores; el agente, nunca. Para el resto no existe:
 * la lista lleva nombres y teléfonos.
 */
async function mayMark(c: Context<AppEnv>, id: string): Promise<boolean> {
  // El agente puede haber creado el evento (y «quien crea, edita»), pero la lista no es para él.
  return (
    !c.get('reviewer').isAgent &&
    (await eventExists(c.env.DB, id)) &&
    (await canEdit(c.env.DB, c.get('reviewer'), { type: 'event', id }))
  );
}

const cipherOf = (c: Context<AppEnv>) => createDataCipher(c.env.DATA_KEY);

async function eventOf(c: Context<AppEnv>, id: string) {
  return findEvent(c.env.DB, await cipherOf(c), id);
}

async function detailResponse(c: Context<AppEnv>, id: string) {
  await purgeSignups(c.env.DB, eventToday(new Date()));
  const event = await eventOf(c, id);
  if (!event) return errorResponse(c, 'not_found');
  return c.json(
    c.get('reviewer').isAdmin ? event : await hideTeamContact(c, event),
  );
}

/** Los datos de contacto del equipo solo los ven admins. */
async function hideTeamContact(
  c: Context<AppEnv>,
  event: EventDetail,
): Promise<EventDetail> {
  const team = await teamPersonIds(c.env.DB);
  const hide = (match: PersonMatch) =>
    team.has(match.id) ? { ...match, neighborhood: '' } : match;
  return {
    ...event,
    guests: event.guests.map((guest) =>
      guest.isTeam
        ? { ...guest, phone: '', neighborhood: '', municipality: '' }
        : guest,
    ),
    signups: event.signups.map((signup) => ({
      ...signup,
      known: signup.known.map(hide),
    })),
  };
}

/** El evento tras crear o cambiar algo por `/admin`: el agente lo recibe sin la lista de personas. */
async function savedResponse(c: Context<AppEnv>, id: string) {
  const event = await eventOf(c, id);
  if (!event) return errorResponse(c, 'not_found');
  const { guests, signups, ...summary } = event;
  return c.json(c.get('reviewer').isAgent ? summary : event);
}

/**
 * El id de la persona que se agrega: la elegida o una nueva. Si es del equipo, queda enlazada a su
 * acceso; si ese acceso ya tiene persona, es esa. Devuelve la respuesta de error si no se puede.
 */
async function savePerson(
  c: Context<AppEnv>,
  guest: NewGuest,
): Promise<string | Response> {
  const db = c.env.DB;
  const { reviewerId } = guest;
  // Enlazar una ficha con un acceso le da a esa persona sus datos y el poder de borrarlos.
  if (reviewerId && !c.get('reviewer').isAdmin) {
    return errorResponse(c, 'forbidden');
  }
  if (reviewerId) {
    if ((await invalidAssigneeIds(db, [reviewerId])).length > 0) {
      return errorResponse(c, 'invalid_request', ['Esa persona no existe.']);
    }
    const linked = await findPersonIdOfReviewer(db, reviewerId);
    if (linked) return linked;
  }
  const cipher = await cipherOf(c);
  if ('personId' in guest) {
    if (!(await findPerson(db, cipher, guest.personId))) {
      return errorResponse(c, 'not_found');
    }
    if (reviewerId) await linkPerson(db, guest.personId, reviewerId);
    return guest.personId;
  }
  const same = await findPeopleByPhone(db, cipher, guest.person.phone);
  if (same.length > 0 && !guest.sharedPhone) {
    const matches: PersonMatch[] = same.map(
      ({ id, name, neighborhood, isTeam }) => ({
        id,
        name,
        neighborhood: isTeam && !c.get('reviewer').isAdmin ? '' : neighborhood,
      }),
    );
    return errorResponse(c, 'conflict', undefined, matches);
  }
  return insertPerson(
    db,
    cipher,
    guest.person,
    reviewerId ?? null,
    c.get('reviewer').id,
    new Date().toISOString(),
  );
}

/**
 * Eventos y asistencia. `/events/*` es de quien marca; `/admin/events/*` y `/admin/people/*`
 * (crear, editar, borrar, exportar) lo cierra el guard de `index.ts`.
 */
export const eventRoute = new Hono<AppEnv>()
  .get('/events', requireReviewer, async (c) =>
    c.json(await listEvents(c.env.DB, c.get('reviewer'))),
  )

  .get('/events/:id', requireReviewer, async (c) => {
    const id = c.req.param('id');
    if (!(await mayMark(c, id))) return errorResponse(c, 'not_found');
    return detailResponse(c, id);
  })

  .get('/events/:id/access', requireReviewer, async (c) => {
    const id = c.req.param('id');
    if (!(await mayMark(c, id))) return errorResponse(c, 'not_found');
    return c.json(
      await resourceAccess(c.env.DB, c.get('reviewer'), { type: 'event', id }),
    );
  })

  // A quién se puede invitar (sin teléfonos).
  .get('/events/:id/candidates', requireReviewer, async (c) => {
    const id = c.req.param('id');
    if (!(await mayMark(c, id))) return errorResponse(c, 'not_found');
    return c.json(
      await listCandidates(
        c.env.DB,
        await cipherOf(c),
        c.get('reviewer').isAdmin,
      ),
    );
  })

  .post('/events/:id/guests', requireReviewer, async (c) => {
    const id = c.req.param('id');
    if (!(await mayMark(c, id))) return errorResponse(c, 'not_found');
    const checked = validateNewGuest(await readJsonObject(c));
    if (!checked.ok) return errorResponse(c, 'invalid_request', checked.errors);
    const guest = checked.value;
    const saved = await savePerson(c, guest);
    if (saved instanceof Response) return saved;
    await addGuest(
      c.env.DB,
      id,
      saved,
      guest.attended === true,
      c.get('reviewer').id,
      new Date().toISOString(),
    );
    return detailResponse(c, id);
  })

  .patch('/events/:id/guests/:personId', requireReviewer, async (c) => {
    const { id, personId } = c.req.param();
    if (!(await mayMark(c, id)) || !(await isGuest(c.env.DB, id, personId))) {
      return errorResponse(c, 'not_found');
    }
    const checked = validateGuestPatch(await readJsonObject(c));
    if (!checked.ok) return errorResponse(c, 'invalid_request', checked.errors);
    const { attended, ...data } = checked.value;
    if (Object.keys(data).length > 0) {
      const cipher = await cipherOf(c);
      const current = await findPerson(c.env.DB, cipher, personId);
      if (current?.isTeam && !c.get('reviewer').isAdmin) {
        return errorResponse(c, 'forbidden');
      }
      const merged = validatePersonInput({ ...current, ...data });
      if (!merged.ok) {
        return errorResponse(c, 'invalid_request', merged.errors);
      }
      await updatePerson(c.env.DB, cipher, personId, merged.value);
    }
    await patchGuest(
      c.env.DB,
      id,
      personId,
      { attended },
      c.get('reviewer').id,
      new Date().toISOString(),
    );
    return detailResponse(c, id);
  })

  // Aprobar una inscripción: entra a la lista como persona nueva o como la que ya tenía ese teléfono.
  .post('/events/:id/signups/:signupId/approve', requireReviewer, async (c) => {
    const { id, signupId } = c.req.param();
    if (!(await mayMark(c, id))) return errorResponse(c, 'not_found');
    const cipher = await cipherOf(c);
    const signup = await findSignup(c.env.DB, cipher, id, signupId);
    if (!signup) return errorResponse(c, 'not_found');
    const body = await readJsonObject(c);
    const chosen =
      typeof body?.personId === 'string' ? body.personId : undefined;
    if (chosen && !signup.known.some((match) => match.id === chosen)) {
      return errorResponse(c, 'invalid_request', [
        'Esa persona no tiene ese teléfono.',
      ]);
    }
    const { name, phone, neighborhood, municipality } = signup;
    const approved = await approveSignup(c.env.DB, cipher, {
      eventId: id,
      signupId,
      personId: chosen,
      person: { name, phone, neighborhood, municipality },
      actorId: c.get('reviewer').id,
      now: new Date().toISOString(),
      grantedAt: signup.createdAt,
    });
    if (!approved) return errorResponse(c, 'not_found');
    return detailResponse(c, id);
  })

  .delete('/events/:id/signups/:signupId', requireReviewer, async (c) => {
    const { id, signupId } = c.req.param();
    if (!(await mayMark(c, id))) return errorResponse(c, 'not_found');
    await deleteSignup(c.env.DB, id, signupId);
    return detailResponse(c, id);
  })

  .get('/events/:id/guests/:personId/invite', requireReviewer, async (c) => {
    const { id, personId } = c.req.param();
    if (!(await mayMark(c, id))) return errorResponse(c, 'not_found');
    const token = await inviteToken(c.env.DB, await cipherOf(c), id, personId);
    return token ? c.json({ token }) : errorResponse(c, 'not_found');
  })

  .delete('/events/:id/guests/:personId/invite', requireReviewer, async (c) => {
    const { id, personId } = c.req.param();
    if (!(await mayMark(c, id))) return errorResponse(c, 'not_found');
    await revokeInvite(c.env.DB, id, personId);
    return c.body(null, 204);
  })

  .put('/admin/events/:id/signup', async (c) => {
    const id = c.req.param('id');
    if (!(await eventExists(c.env.DB, id))) {
      return errorResponse(c, 'not_found');
    }
    const body = await readJsonObject(c);
    if (typeof body?.open !== 'boolean') {
      return errorResponse(c, 'invalid_request');
    }
    if (body.open) await ensureSlug(c.env.DB, id);
    await setSignupOpen(c.env.DB, id, body.open);
    return detailResponse(c, id);
  })

  .post('/admin/events', async (c) => {
    const checked = validateEventInput(await readJsonObject(c));
    if (!checked.ok) return errorResponse(c, 'invalid_request', checked.errors);
    if ((await missingLabelIds(c.env.DB, checked.value.labelIds)).length > 0) {
      return errorResponse(c, 'invalid_request', [
        'Alguna etiqueta no existe.',
      ]);
    }
    if (
      checked.value.slug &&
      (await isSlugTaken(c.env.DB, checked.value.slug, ''))
    ) {
      return errorResponse(c, 'conflict', [
        'Esa dirección ya la usa otro evento.',
      ]);
    }
    const id = await insertEvent(
      c.env.DB,
      checked.value,
      c.get('reviewer').id,
      new Date().toISOString(),
    );
    return c.json({ id }, 201);
  })

  // Solo cambia lo que venga: el resto (etiquetas incluidas) se queda como estaba.
  .patch('/admin/events/:id', async (c) => {
    const id = c.req.param('id');
    const current = await eventOf(c, id);
    if (!current) return errorResponse(c, 'not_found');
    const body = await readJsonObject(c);
    if (!body) return errorResponse(c, 'invalid_request');
    const checked = validateEventInput({
      ...current,
      labelIds: current.labels.map((label) => label.id),
      ...body,
    });
    if (!checked.ok) return errorResponse(c, 'invalid_request', checked.errors);
    if ((await missingLabelIds(c.env.DB, checked.value.labelIds)).length > 0) {
      return errorResponse(c, 'invalid_request', [
        'Alguna etiqueta no existe.',
      ]);
    }
    if (
      checked.value.slug &&
      (await isSlugTaken(c.env.DB, checked.value.slug, id))
    ) {
      return errorResponse(c, 'conflict', [
        'Esa dirección ya la usa otro evento.',
      ]);
    }
    await updateEvent(c.env.DB, id, checked.value);
    return savedResponse(c, id);
  })

  .delete('/admin/events/:id', async (c) => {
    await deleteEvent(c.env.DB, c.req.param('id'));
    return c.body(null, 204);
  })

  .put('/admin/events/:id/editors', async (c) => {
    const id = c.req.param('id');
    if (!(await eventExists(c.env.DB, id))) {
      return errorResponse(c, 'not_found');
    }
    return saveEditorsResponse(c, { type: 'event', id });
  })

  .post('/admin/events/:id/materials', async (c) => {
    const id = c.req.param('id');
    const checked = validateMaterial(await readJsonObject(c));
    if (!checked.ok) return errorResponse(c, 'invalid_request', checked.errors);
    const { kind, id: itemId } = checked.value;
    if (
      !(await eventExists(c.env.DB, id)) ||
      !(await materialExists(c.env.DB, { kind, id: itemId }))
    ) {
      return errorResponse(c, 'not_found');
    }
    await addMaterial(
      c.env.DB,
      id,
      checked.value,
      c.get('reviewer').id,
      new Date().toISOString(),
    );
    return savedResponse(c, id);
  })

  // Invitar personas nuevas en lote (admins y el agente). Es solo de **escritura**: la respuesta no dice nombres
  // ni cuáles ya estaban guardadas (si no, se podría sondear qué teléfonos hay en el sistema).
  .post('/admin/events/:id/people', async (c) => {
    const id = c.req.param('id');
    const reviewer = c.get('reviewer');
    if (
      !(await eventExists(c.env.DB, id)) ||
      !(await canEdit(c.env.DB, reviewer, { type: 'event', id }))
    ) {
      return errorResponse(c, 'not_found');
    }
    const checked = validateGuestBatch(await readJsonObject(c));
    if (!checked.ok) return errorResponse(c, 'invalid_request', checked.errors);
    const cipher = await cipherOf(c);
    const now = new Date().toISOString();
    let added = 0;
    for (const person of checked.value) {
      // Con el teléfono ya guardado se usa esa persona; si hay varias con él, no se adivina cuál.
      const same = await findPeopleByPhone(c.env.DB, cipher, person.phone);
      if (same.length > 1) continue;
      const personId =
        same[0]?.id ??
        (await insertPerson(c.env.DB, cipher, person, null, reviewer.id, now));
      if (await isGuest(c.env.DB, id, personId)) continue;
      await addGuest(c.env.DB, id, personId, false, reviewer.id, now);
      added++;
    }
    if (added > 0) {
      await c.env.DB.batch(
        auditStatements(c.env.DB, 'event', id, reviewer.id, now, [
          { field: 'people_added', from: null, to: String(added) },
        ]),
      );
    }
    return c.json({ added, skipped: checked.value.length - added });
  })

  .delete('/admin/events/:id/materials/:kind/:itemId', async (c) => {
    const { id, kind, itemId } = c.req.param();
    await removeMaterial(c.env.DB, id, { kind, id: itemId });
    return savedResponse(c, id);
  })

  .post('/admin/events/:id/invite', async (c) => {
    const id = c.req.param('id');
    const body = await readJsonObject(c);
    const from = typeof body?.fromEventId === 'string' ? body.fromEventId : '';
    // Hay que poder editar los dos: si no, invitar serviría para averiguar quién está en un evento ajeno.
    const editable = async (eventId: string) =>
      (await eventExists(c.env.DB, eventId)) &&
      (await canEdit(c.env.DB, c.get('reviewer'), {
        type: 'event',
        id: eventId,
      }));
    if (!(await editable(id)) || !(await editable(from))) {
      return errorResponse(c, 'not_found');
    }
    await inviteFromEvent(c.env.DB, id, from, new Date().toISOString());
    return savedResponse(c, id);
  })

  .delete('/admin/events/:id/guests/:personId', async (c) => {
    const { id, personId } = c.req.param();
    await removeGuest(c.env.DB, id, personId);
    return detailResponse(c, id);
  })

  // La lista para descargar: queda en el historial quién la pidió y cuántas personas llevaba.
  .post('/admin/events/:id/export', async (c) => {
    const id = c.req.param('id');
    const event = await eventOf(c, id);
    if (!event) return errorResponse(c, 'not_found');
    await recordExport(
      c.env.DB,
      id,
      event.guests.length,
      c.get('reviewer').id,
      new Date().toISOString(),
    );
    return c.json(event.guests);
  })

  // Al armar un evento nuevo: la misma lista, y guardar a alguien todavía sin evento.
  .get('/admin/people', async (c) =>
    c.json(await listCandidates(c.env.DB, await cipherOf(c), true)),
  )

  .post('/admin/people', async (c) => {
    const checked = validateNewGuest(await readJsonObject(c));
    if (!checked.ok) return errorResponse(c, 'invalid_request', checked.errors);
    const saved = await savePerson(c, checked.value);
    if (saved instanceof Response) return saved;
    return c.json(await findPerson(c.env.DB, await cipherOf(c), saved), 201);
  })

  .delete('/admin/people/:id', async (c) => {
    await deletePerson(c.env.DB, c.req.param('id'));
    return c.body(null, 204);
  });
