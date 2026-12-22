import {
  type CatalogLabel,
  canOnLabel,
  type LabelDetail,
  type LabelGroup,
  type LabelRole,
  type PersonProfile,
  sameLabelName,
  validateAssignmentsInput,
  validateLabelDescriptionInput,
  validateLabelGroupInput,
  validateLabelInput,
  validateLabelRoleInput,
} from '@colaboradocs/review-core';
import { Hono } from 'hono';
import { requireReviewer } from '@/access/auth.middleware';
import type { AppEnv } from '@/shared/env.types';
import { errorResponse, readJsonObject } from '@/shared/http.utils';
import {
  deleteLabel,
  deleteLabelGroup,
  findLabel,
  findLabelGroup,
  insertLabel,
  insertLabelGroup,
  listLabelGroups,
  listLabels,
  renameLabelGroup,
  setLabelDetails,
  updateLabel,
} from '@/shared/label.queries';
import {
  deleteLabelRole,
  findLabelRole,
  insertLabelRole,
  invalidAssigneeIds,
  labelPermissionsFor,
  listLabelAssignments,
  listLabelRoles,
  listPersonLabels,
  missingLabelRoleIds,
  setLabelAssignments,
  updateLabelRole,
} from '@/shared/label-role.queries';

/** ¿Hay otra etiqueta con ese nombre (sin distinguir mayúsculas ni acentos)? `exceptId` es la que se renombra. */
async function nameTaken(
  db: D1Database,
  name: string,
  exceptId?: string,
): Promise<boolean> {
  const labels = await listLabels(db);
  return labels.some(
    (label) => label.id !== exceptId && sameLabelName(label.name, name),
  );
}

/** ¿Hay otro grupo con ese nombre (sin distinguir mayúsculas ni acentos)? `exceptId` es el que se renombra. */
async function groupNameTaken(
  db: D1Database,
  name: string,
  exceptId?: string,
): Promise<boolean> {
  const groups = await listLabelGroups(db);
  return groups.some(
    (group) => group.id !== exceptId && sameLabelName(group.name, name),
  );
}

/** ¿Hay otro rol de etiqueta con ese nombre (sin distinguir mayúsculas ni acentos)? `exceptId` es el que se renombra. */
async function roleNameTaken(
  db: D1Database,
  name: string,
  exceptId?: string,
): Promise<boolean> {
  const roles = await listLabelRoles(db);
  return roles.some(
    (role) => role.id !== exceptId && sameLabelName(role.name, name),
  );
}

/**
 * El catálogo de etiquetas, sus grupos y los roles de etiqueta, el mismo para tareas, documentos y
 * presentaciones. Verlo es de todas las personas (`GET /labels`, `/labels/:id`, `/label-groups`,
 * `/label-roles`); crear, renombrar, agrupar y borrar etiquetas, grupos y roles es `/admin/*`: el guard y el
 * permiso (`labels:admin`) los pone `index.ts` con la tabla de `review-core`. Lo que se hace **dentro de una
 * etiqueta** (su descripción y quién tiene qué rol) lo decide `canOnLabel`: un admin, o quien tenga en esa
 * etiqueta un rol con el permiso.
 */
export const labelsRoute = new Hono<AppEnv>()
  .get('/labels', requireReviewer, async (c) =>
    c.json(await listLabels(c.env.DB)),
  )

  .get('/labels/:id', requireReviewer, async (c) => {
    const label = await findLabel(c.env.DB, c.req.param('id'));
    if (!label) return errorResponse(c, 'not_found');
    const viewer = c.get('reviewer');
    const held = await labelPermissionsFor(c.env.DB, label.id, viewer.id);
    const detail: LabelDetail = {
      ...label,
      assignments: await listLabelAssignments(c.env.DB, label.id),
      canEdit: canOnLabel(viewer, 'label:edit', held),
      canAssign: canOnLabel(viewer, 'label:assign', held),
      canManageTasks: canOnLabel(viewer, 'label:tasks', held),
      canManageContent: canOnLabel(viewer, 'label:content', held),
    };
    return c.json(detail);
  })

  // La ficha de una persona (su dato de rol y las etiquetas donde tiene un rol): la ve cualquiera con sesión.
  .get('/people/:id', requireReviewer, async (c) => {
    const id = c.req.param('id');
    const person = await c.env.DB.prepare(
      `SELECT r.id, r.name, r.municipality, av.updated_at AS avatar_at
       FROM reviewers r LEFT JOIN avatars av ON av.reviewer_id = r.id
       WHERE r.id = ? AND r.revoked_at IS NULL`,
    )
      .bind(id)
      .first<{
        id: string;
        name: string;
        municipality: string | null;
        avatar_at: string | null;
      }>();
    if (!person) return errorResponse(c, 'not_found');
    return c.json({
      id: person.id,
      name: person.name,
      municipality: person.municipality,
      avatarAt: person.avatar_at,
      labels: await listPersonLabels(c.env.DB, id),
    } satisfies PersonProfile);
  })

  .patch('/labels/:id', requireReviewer, async (c) => {
    const id = c.req.param('id');
    const label = await findLabel(c.env.DB, id);
    if (!label) return errorResponse(c, 'not_found');
    const held = await labelPermissionsFor(c.env.DB, id, c.get('reviewer').id);
    if (!canOnLabel(c.get('reviewer'), 'label:edit', held)) {
      return errorResponse(c, 'forbidden');
    }
    const checked = validateLabelDescriptionInput(await readJsonObject(c));
    if (!checked.ok) return errorResponse(c, 'invalid_request', checked.errors);
    await setLabelDetails(c.env.DB, id, checked.value);
    return c.json({ ...label, ...checked.value } satisfies CatalogLabel);
  })

  // La lista completa de quién tiene qué rol en la etiqueta; vacía las quita todas.
  .put('/labels/:id/assignments', requireReviewer, async (c) => {
    const id = c.req.param('id');
    if (!(await findLabel(c.env.DB, id))) return errorResponse(c, 'not_found');
    const held = await labelPermissionsFor(c.env.DB, id, c.get('reviewer').id);
    if (!canOnLabel(c.get('reviewer'), 'label:assign', held)) {
      return errorResponse(c, 'forbidden');
    }
    const checked = validateAssignmentsInput(await readJsonObject(c));
    if (!checked.ok) return errorResponse(c, 'invalid_request', checked.errors);
    const { assignments } = checked.value;
    const roleIds = [...new Set(assignments.map((item) => item.roleId))];
    if ((await missingLabelRoleIds(c.env.DB, roleIds)).length > 0) {
      return errorResponse(c, 'invalid_request', ['Algún rol no existe.']);
    }
    const personIds = [...new Set(assignments.map((item) => item.personId))];
    if ((await invalidAssigneeIds(c.env.DB, personIds)).length > 0) {
      return errorResponse(c, 'invalid_request', [
        'Alguna persona no existe, está revocada o es un agente.',
      ]);
    }
    await setLabelAssignments(c.env.DB, id, assignments, {
      actorId: c.get('reviewer').id,
      at: new Date().toISOString(),
    });
    return c.json(await listLabelAssignments(c.env.DB, id));
  })

  .get('/label-roles', requireReviewer, async (c) =>
    c.json(await listLabelRoles(c.env.DB)),
  )

  .get('/label-groups', requireReviewer, async (c) =>
    c.json(await listLabelGroups(c.env.DB)),
  )

  .post('/admin/labels', async (c) => {
    const checked = validateLabelInput(await readJsonObject(c));
    if (!checked.ok) return errorResponse(c, 'invalid_request', checked.errors);
    const { name, groupId = null } = checked.value;
    if (name === undefined) return errorResponse(c, 'invalid_request');
    if (await nameTaken(c.env.DB, name)) return errorResponse(c, 'name_taken');
    if (groupId !== null && !(await findLabelGroup(c.env.DB, groupId))) {
      return errorResponse(c, 'invalid_request', ['El grupo no existe.']);
    }
    const label: CatalogLabel = {
      id: crypto.randomUUID(),
      name,
      groupId,
      description: null,
      icon: null,
      color: null,
    };
    await insertLabel(c.env.DB, label, new Date().toISOString());
    return c.json(label, 201);
  })

  .patch('/admin/labels/:id', async (c) => {
    const id = c.req.param('id');
    const current = await findLabel(c.env.DB, id);
    if (!current) return errorResponse(c, 'not_found');
    const checked = validateLabelInput(await readJsonObject(c), false);
    if (!checked.ok) return errorResponse(c, 'invalid_request', checked.errors);
    const { name = current.name, groupId = current.groupId } = checked.value;
    if (await nameTaken(c.env.DB, name, id)) {
      return errorResponse(c, 'name_taken');
    }
    if (groupId !== null && !(await findLabelGroup(c.env.DB, groupId))) {
      return errorResponse(c, 'invalid_request', ['El grupo no existe.']);
    }
    const label: CatalogLabel = {
      id,
      name,
      groupId,
      description: current.description,
      icon: current.icon,
      color: current.color,
    };
    await updateLabel(c.env.DB, label);
    return c.json(label);
  })

  // Borrar una etiqueta en uso la suelta de todo: tareas, documentos y presentaciones siguen, sin ella.
  .delete('/admin/labels/:id', async (c) => {
    const id = c.req.param('id');
    if (!(await findLabel(c.env.DB, id))) return errorResponse(c, 'not_found');
    await deleteLabel(c.env.DB, id);
    return c.body(null, 204);
  })

  .post('/admin/label-groups', async (c) => {
    const checked = validateLabelGroupInput(await readJsonObject(c));
    if (!checked.ok) return errorResponse(c, 'invalid_request', checked.errors);
    const { name } = checked.value;
    if (await groupNameTaken(c.env.DB, name)) {
      return errorResponse(c, 'name_taken');
    }
    const group: LabelGroup = { id: crypto.randomUUID(), name };
    await insertLabelGroup(c.env.DB, group, new Date().toISOString());
    return c.json(group, 201);
  })

  .patch('/admin/label-groups/:id', async (c) => {
    const id = c.req.param('id');
    if (!(await findLabelGroup(c.env.DB, id))) {
      return errorResponse(c, 'not_found');
    }
    const checked = validateLabelGroupInput(await readJsonObject(c));
    if (!checked.ok) return errorResponse(c, 'invalid_request', checked.errors);
    const { name } = checked.value;
    if (await groupNameTaken(c.env.DB, name, id)) {
      return errorResponse(c, 'name_taken');
    }
    await renameLabelGroup(c.env.DB, id, name);
    return c.json({ id, name } satisfies LabelGroup);
  })

  // Borrar un grupo deja sus etiquetas sin grupo: no se borran.
  .delete('/admin/label-groups/:id', async (c) => {
    const id = c.req.param('id');
    if (!(await findLabelGroup(c.env.DB, id))) {
      return errorResponse(c, 'not_found');
    }
    await deleteLabelGroup(c.env.DB, id);
    return c.body(null, 204);
  })

  .post('/admin/label-roles', async (c) => {
    const checked = validateLabelRoleInput(await readJsonObject(c));
    if (!checked.ok) return errorResponse(c, 'invalid_request', checked.errors);
    const { name, permissions = [] } = checked.value;
    if (name === undefined) return errorResponse(c, 'invalid_request');
    if (await roleNameTaken(c.env.DB, name)) {
      return errorResponse(c, 'name_taken');
    }
    const role: LabelRole = { id: crypto.randomUUID(), name, permissions };
    await insertLabelRole(c.env.DB, role, {
      actorId: c.get('reviewer').id,
      at: new Date().toISOString(),
    });
    return c.json(role, 201);
  })

  .patch('/admin/label-roles/:id', async (c) => {
    const id = c.req.param('id');
    const current = await findLabelRole(c.env.DB, id);
    if (!current) return errorResponse(c, 'not_found');
    const checked = validateLabelRoleInput(await readJsonObject(c), false);
    if (!checked.ok) return errorResponse(c, 'invalid_request', checked.errors);
    const { name = current.name, permissions = current.permissions } =
      checked.value;
    if (await roleNameTaken(c.env.DB, name, id)) {
      return errorResponse(c, 'name_taken');
    }
    const role: LabelRole = { id, name, permissions };
    await updateLabelRole(c.env.DB, role, current, {
      actorId: c.get('reviewer').id,
      at: new Date().toISOString(),
    });
    return c.json(role);
  })

  // Borrar un rol en uso lo suelta de todas las etiquetas: las personas y las etiquetas siguen.
  .delete('/admin/label-roles/:id', async (c) => {
    const id = c.req.param('id');
    const role = await findLabelRole(c.env.DB, id);
    if (!role) return errorResponse(c, 'not_found');
    await deleteLabelRole(c.env.DB, role, {
      actorId: c.get('reviewer').id,
      at: new Date().toISOString(),
    });
    return c.body(null, 204);
  });
