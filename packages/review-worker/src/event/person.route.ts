import {
  type PersonInput,
  type PersonLink,
  validatePersonInput,
} from '@colaboradocs/review-core';
import { type Context, Hono } from 'hono';
import { requireReviewer } from '@/access/auth.middleware';
import { createDataCipher } from '@/event/data.crypto';
import {
  deletePerson,
  findPeopleByPhone,
  findPerson,
  findPersonIdOfReviewer,
  insertPerson,
  linkPerson,
  mergePeople,
  reviewerOfPerson,
  updatePerson,
} from '@/event/person.queries';
import type { AppEnv } from '@/shared/env.types';
import { errorResponse, readJsonObject } from '@/shared/http.utils';
import { invalidAssigneeIds } from '@/shared/label-role.queries';

async function personOfReviewer(c: Context<AppEnv>, reviewerId: string) {
  const cipher = await createDataCipher(c.env.DATA_KEY);
  const id = await findPersonIdOfReviewer(c.env.DB, reviewerId);
  return id ? findPerson(c.env.DB, cipher, id) : null;
}

/** Guarda los datos de un acceso: cambia su persona o, si no tiene, crea una ya enlazada. */
async function saveContact(
  c: Context<AppEnv>,
  reviewerId: string,
): Promise<Response | null> {
  const body = await readJsonObject(c);
  const checked = validatePersonInput(body?.person);
  if (!checked.ok) return errorResponse(c, 'invalid_request', checked.errors);
  const person: PersonInput = checked.value;
  const cipher = await createDataCipher(c.env.DATA_KEY);
  const id = await findPersonIdOfReviewer(c.env.DB, reviewerId);
  if (id) {
    await updatePerson(c.env.DB, cipher, id, person);
    return null;
  }
  if (body?.consent !== true) {
    return errorResponse(c, 'invalid_request', [
      'Falta la autorización de datos.',
    ]);
  }
  await insertPerson(
    c.env.DB,
    cipher,
    person,
    reviewerId,
    c.get('reviewer').id,
    new Date().toISOString(),
  );
  return null;
}

/** La ficha que ve un admin, con las otras personas que comparten teléfono. */
async function linkResponse(c: Context<AppEnv>, reviewerId: string) {
  const person = await personOfReviewer(c, reviewerId);
  const cipher = await createDataCipher(c.env.DATA_KEY);
  const same = person
    ? await findPeopleByPhone(c.env.DB, cipher, person.phone)
    : [];
  const link: PersonLink = {
    person,
    duplicates: same
      .filter((other) => other.id !== person?.id)
      .map(({ id, name, neighborhood }) => ({ id, name, neighborhood })),
  };
  return c.json(link);
}

const missingReviewer = async (c: Context<AppEnv>, id: string) =>
  (await invalidAssigneeIds(c.env.DB, [id])).length > 0;

/**
 * Los datos de contacto fuera de un evento. `/me/person` es lo propio: nunca busca, muestra ni enlaza
 * a nadie por su teléfono (cualquiera podría escribir el de otra persona). Eso lo hace un admin en
 * `/admin/people/by-reviewer/*`, que cierra el guard de `index.ts`.
 */
export const personRoute = new Hono<AppEnv>()
  .use('/me/person', requireReviewer, async (c, next) => {
    if (c.get('reviewer').isAgent) return errorResponse(c, 'forbidden');
    await next();
  })

  .get('/me/person', async (c) =>
    c.json(await personOfReviewer(c, c.get('reviewer').id)),
  )

  .put('/me/person', async (c) => {
    const me = c.get('reviewer').id;
    const failed = await saveContact(c, me);
    return failed ?? c.json(await personOfReviewer(c, me));
  })

  .delete('/me/person', async (c) => {
    const id = await findPersonIdOfReviewer(c.env.DB, c.get('reviewer').id);
    if (id) await deletePerson(c.env.DB, id);
    return c.body(null, 204);
  })

  .get('/admin/people/by-reviewer/:reviewerId', async (c) => {
    const reviewerId = c.req.param('reviewerId');
    if (await missingReviewer(c, reviewerId)) {
      return errorResponse(c, 'not_found');
    }
    return linkResponse(c, reviewerId);
  })

  .put('/admin/people/by-reviewer/:reviewerId', async (c) => {
    const reviewerId = c.req.param('reviewerId');
    if (await missingReviewer(c, reviewerId)) {
      return errorResponse(c, 'not_found');
    }
    return (await saveContact(c, reviewerId)) ?? linkResponse(c, reviewerId);
  })

  .post('/admin/people/by-reviewer/:reviewerId/choose', async (c) => {
    const reviewerId = c.req.param('reviewerId');
    const body = await readJsonObject(c);
    const keep = typeof body?.keep === 'string' ? body.keep : '';
    const drop = typeof body?.drop === 'string' ? body.drop : undefined;
    if (!keep || (await missingReviewer(c, reviewerId))) {
      return errorResponse(c, 'not_found');
    }
    const current = await findPersonIdOfReviewer(c.env.DB, reviewerId);
    const others = [...new Set([current, drop])].filter(
      (id): id is string => Boolean(id) && id !== keep,
    );
    // Todo se comprueba antes de tocar nada: ni inexistentes ni fichas de otro acceso.
    for (const id of [keep, ...others]) {
      const owner = await reviewerOfPerson(c.env.DB, id);
      if (owner === undefined) return errorResponse(c, 'not_found');
      if (owner !== null && owner !== reviewerId) {
        return errorResponse(c, 'invalid_request', [
          'Esa persona es de otro acceso.',
        ]);
      }
    }
    for (const id of others) await mergePeople(c.env.DB, keep, id);
    await linkPerson(c.env.DB, keep, reviewerId);
    return linkResponse(c, reviewerId);
  });
