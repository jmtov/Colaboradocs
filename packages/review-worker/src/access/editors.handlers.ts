import {
  type ResourceAccess,
  type Reviewer,
  validateEditorsInput,
} from '@colaboradocs/review-core';
import type { Context } from 'hono';
import {
  canEdit,
  findAuthorship,
  findCreatorId,
  listEditors,
  type Resource,
  setEditors,
} from '@/access/editors.queries';
import type { AppEnv } from '@/shared/env.types';
import { errorResponse, readJsonObject } from '@/shared/http.utils';
import { missingLabelIds } from '@/shared/label.queries';
import { invalidAssigneeIds } from '@/shared/label-role.queries';

/** Cambiar la lista de editores es de admins y de quien lo creó. */
async function canManage(
  db: D1Database,
  viewer: Pick<Reviewer, 'id' | 'isAdmin'>,
  resource: Resource,
): Promise<boolean> {
  return viewer.isAdmin || (await findCreatorId(db, resource)) === viewer.id;
}

/** Quién lo edita y qué puede hacer quien pregunta. Quien llama ya comprobó que existe. */
export async function resourceAccess(
  db: D1Database,
  viewer: Pick<Reviewer, 'id' | 'isAdmin'>,
  resource: Resource,
): Promise<ResourceAccess> {
  return {
    canEdit: await canEdit(db, viewer, resource),
    canManage: await canManage(db, viewer, resource),
    ...(await findAuthorship(db, resource)),
    editors: await listEditors(db, resource),
  };
}

/** `PUT …/editors`: deja la lista tal cual llega. Quien llama ya comprobó que existe. */
export async function saveEditorsResponse(
  c: Context<AppEnv>,
  resource: Resource,
) {
  const reviewer = c.get('reviewer');
  if (!(await canManage(c.env.DB, reviewer, resource))) {
    return errorResponse(c, 'forbidden');
  }
  const checked = validateEditorsInput(await readJsonObject(c));
  if (!checked.ok) return errorResponse(c, 'invalid_request', checked.errors);
  const { personIds, labelIds } = checked.value;
  if ((await invalidAssigneeIds(c.env.DB, personIds)).length > 0) {
    return errorResponse(c, 'invalid_request', [
      'Alguna persona no existe o no puede editar.',
    ]);
  }
  if ((await missingLabelIds(c.env.DB, labelIds)).length > 0) {
    return errorResponse(c, 'invalid_request', ['Alguna etiqueta no existe.']);
  }
  await setEditors(
    c.env.DB,
    resource,
    personIds,
    labelIds,
    reviewer.id,
    new Date().toISOString(),
  );
  return c.body(null, 204);
}
