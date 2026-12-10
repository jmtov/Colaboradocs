import {
  type CatalogLabel,
  type LabelGroup,
  sameLabelName,
  validateLabelGroupInput,
  validateLabelInput,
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
  updateLabel,
} from '@/shared/label.queries';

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

/**
 * El catálogo de etiquetas y sus grupos, el mismo para tareas, documentos y presentaciones. Verlo es de
 * todas las personas (`GET /labels`, `GET /label-groups`); crear, renombrar, agrupar y borrar es
 * `/admin/*`: el guard y el permiso (`labels:admin`) los pone `index.ts` con la tabla de `review-core`.
 */
export const labelsRoute = new Hono<AppEnv>()
  .get('/labels', requireReviewer, async (c) =>
    c.json(await listLabels(c.env.DB)),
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
    const label: CatalogLabel = { id: crypto.randomUUID(), name, groupId };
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
    const label: CatalogLabel = { id, name, groupId };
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
  });
