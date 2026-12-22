import type {
  AuditChange,
  AuditStamp,
  LabelAssignment,
  LabelPermission,
  LabelRole,
  PersonLabel,
} from '@colaboradocs/review-core';
import { auditStatements } from '@/shared/audit.queries';

/** «nombre: permiso, permiso»: lo que se guarda del rol cuando nace o se borra. */
const describeRole = (role: LabelRole) =>
  `${role.name}: ${[...role.permissions].sort().join(',')}`;

const roleAudit = (
  db: D1Database,
  roleId: string,
  by: AuditStamp,
  changes: AuditChange[],
) => auditStatements(db, 'label_role', roleId, by.actorId, by.at, changes);

type RoleRow = { id: string; name: string };
type PermissionRow = { role_id: string; permission: LabelPermission };

/** Los roles de etiqueta con sus permisos, por nombre. */
export async function listLabelRoles(db: D1Database): Promise<LabelRole[]> {
  const [roles, permissions] = await Promise.all([
    db
      .prepare('SELECT id, name FROM label_roles ORDER BY name COLLATE NOCASE')
      .all<RoleRow>(),
    db
      .prepare('SELECT role_id, permission FROM label_role_permissions')
      .all<PermissionRow>(),
  ]);
  return roles.results.map((role) => ({
    ...role,
    permissions: permissions.results
      .filter((row) => row.role_id === role.id)
      .map((row) => row.permission),
  }));
}

export async function findLabelRole(
  db: D1Database,
  id: string,
): Promise<LabelRole | null> {
  const roles = await listLabelRoles(db);
  return roles.find((role) => role.id === id) ?? null;
}

/** Los ids de `ids` que no existen en el catálogo de roles (vacío si todos existen). */
export async function missingLabelRoleIds(
  db: D1Database,
  ids: string[],
): Promise<string[]> {
  const known = new Set((await listLabelRoles(db)).map((role) => role.id));
  return ids.filter((id) => !known.has(id));
}

function permissionStatements(
  db: D1Database,
  role: LabelRole,
): D1PreparedStatement[] {
  return role.permissions.map((permission) =>
    db
      .prepare(
        'INSERT INTO label_role_permissions (role_id, permission) VALUES (?, ?)',
      )
      .bind(role.id, permission),
  );
}

export async function insertLabelRole(
  db: D1Database,
  role: LabelRole,
  by: AuditStamp,
): Promise<void> {
  await db.batch([
    db
      .prepare(
        'INSERT INTO label_roles (id, name, created_at) VALUES (?, ?, ?)',
      )
      .bind(role.id, role.name, by.at),
    ...permissionStatements(db, role),
    ...roleAudit(db, role.id, by, [
      { field: 'created', from: null, to: describeRole(role) },
    ]),
  ]);
}

/** Guarda el rol ya cambiado: nombre y la lista completa de permisos. Una sola transacción. */
export async function updateLabelRole(
  db: D1Database,
  role: LabelRole,
  previous: LabelRole,
  by: AuditStamp,
): Promise<void> {
  const changes: AuditChange[] = [];
  if (role.name !== previous.name) {
    changes.push({ field: 'name', from: previous.name, to: role.name });
  }
  const from = [...previous.permissions].sort().join(',');
  const to = [...role.permissions].sort().join(',');
  if (from !== to) changes.push({ field: 'permissions', from, to });
  await db.batch([
    db
      .prepare('UPDATE label_roles SET name = ? WHERE id = ?')
      .bind(role.name, role.id),
    db
      .prepare('DELETE FROM label_role_permissions WHERE role_id = ?')
      .bind(role.id),
    ...permissionStatements(db, role),
    ...roleAudit(db, role.id, by, changes),
  ]);
}

/** Borra el rol y lo suelta de todas las etiquetas que lo usaban (las personas y las etiquetas siguen). Una sola transacción. */
export async function deleteLabelRole(
  db: D1Database,
  role: LabelRole,
  by: AuditStamp,
): Promise<void> {
  const id = role.id;
  await db.batch([
    db.prepare('DELETE FROM label_assignments WHERE role_id = ?').bind(id),
    db.prepare('DELETE FROM label_role_permissions WHERE role_id = ?').bind(id),
    db.prepare('DELETE FROM label_roles WHERE id = ?').bind(id),
    ...roleAudit(db, id, by, [
      { field: 'deleted', from: describeRole(role), to: null },
    ]),
  ]);
}

type AssignmentRow = {
  role_id: string;
  person_id: string;
  person_name: string;
  avatar_at: string | null;
};

/**
 * Quién tiene qué rol en una etiqueta, por rol y nombre. Las personas revocadas no salen: ya no pueden
 * entrar, y su asignación no cuenta (sigue guardada por si se les devuelve el acceso).
 */
export async function listLabelAssignments(
  db: D1Database,
  labelId: string,
): Promise<LabelAssignment[]> {
  const { results } = await db
    .prepare(
      `SELECT a.role_id, a.person_id, r.name AS person_name, av.updated_at AS avatar_at
       FROM label_assignments a
       JOIN reviewers r ON r.id = a.person_id AND r.revoked_at IS NULL
       JOIN label_roles lr ON lr.id = a.role_id
       LEFT JOIN avatars av ON av.reviewer_id = a.person_id
       WHERE a.label_id = ?
       ORDER BY lr.name COLLATE NOCASE, r.name COLLATE NOCASE`,
    )
    .bind(labelId)
    .all<AssignmentRow>();
  return results.map((row) => ({
    roleId: row.role_id,
    person: {
      id: row.person_id,
      name: row.person_name,
      avatarAt: row.avatar_at,
    },
  }));
}

/** Deja a la etiqueta con exactamente esas asignaciones (la lista vacía las quita todas). Una sola transacción. */
export async function setLabelAssignments(
  db: D1Database,
  labelId: string,
  assignments: { roleId: string; personId: string }[],
  by: AuditStamp,
): Promise<void> {
  // Todas las asignaciones guardadas, también las de personas revocadas: es lo que cambia de verdad.
  const { results: stored } = await db
    .prepare(
      'SELECT role_id, person_id FROM label_assignments WHERE label_id = ?',
    )
    .bind(labelId)
    .all<{ role_id: string; person_id: string }>();
  const key = (roleId: string, personId: string) => `${roleId}:${personId}`;
  const from = stored
    .map((row) => key(row.role_id, row.person_id))
    .sort()
    .join(',');
  const to = assignments
    .map((item) => key(item.roleId, item.personId))
    .sort()
    .join(',');
  await db.batch([
    db
      .prepare('DELETE FROM label_assignments WHERE label_id = ?')
      .bind(labelId),
    ...assignments.map((assignment) =>
      db
        .prepare(
          'INSERT INTO label_assignments (label_id, role_id, person_id) VALUES (?, ?, ?)',
        )
        .bind(labelId, assignment.roleId, assignment.personId),
    ),
    ...auditStatements(
      db,
      'label',
      labelId,
      by.actorId,
      by.at,
      from === to
        ? []
        : [{ field: 'assignments', from: from || null, to: to || null }],
    ),
  ]);
}

/** Las etiquetas donde la persona tiene algún rol, con el nombre de cada rol (una fila por etiqueta). */
export async function listPersonLabels(
  db: D1Database,
  personId: string,
): Promise<PersonLabel[]> {
  const { results } = await db
    .prepare(
      `SELECT l.id, l.name, l.icon, l.color, lr.name AS role_name
       FROM label_assignments a
       JOIN labels l ON l.id = a.label_id
       JOIN label_roles lr ON lr.id = a.role_id
       WHERE a.person_id = ?
       ORDER BY l.name COLLATE NOCASE, lr.name COLLATE NOCASE`,
    )
    .bind(personId)
    .all<{
      id: string;
      name: string;
      icon: string | null;
      color: PersonLabel['color'];
      role_name: string;
    }>();
  const byLabel = new Map<string, PersonLabel>();
  for (const row of results) {
    const found = byLabel.get(row.id);
    if (found) found.roles.push(row.role_name);
    else
      byLabel.set(row.id, {
        id: row.id,
        name: row.name,
        icon: row.icon,
        color: row.color,
        roles: [row.role_name],
      });
  }
  return [...byLabel.values()];
}

/** Los permisos que los roles de la persona le dan en esa etiqueta (vacío si no tiene ninguno). */
export async function labelPermissionsFor(
  db: D1Database,
  labelId: string,
  personId: string,
): Promise<LabelPermission[]> {
  const { results } = await db
    .prepare(
      `SELECT DISTINCT p.permission
       FROM label_assignments a
       JOIN label_role_permissions p ON p.role_id = a.role_id
       WHERE a.label_id = ? AND a.person_id = ?`,
    )
    .bind(labelId, personId)
    .all<{ permission: LabelPermission }>();
  return results.map((row) => row.permission);
}

/** Los ids de las etiquetas donde la persona tiene ese permiso (por omisión `label:tasks`), por un rol que se le asignó ahí. */
export async function managedLabelIdsFor(
  db: D1Database,
  personId: string,
  permission: LabelPermission = 'label:tasks',
): Promise<string[]> {
  const { results } = await db
    .prepare(
      `SELECT DISTINCT a.label_id
       FROM label_assignments a
       JOIN label_role_permissions p ON p.role_id = a.role_id
       WHERE a.person_id = ? AND p.permission = ?`,
    )
    .bind(personId, permission)
    .all<{ label_id: string }>();
  return results.map((row) => row.label_id);
}

/** ¿Cada id es una persona activa y no un agente? Devuelve los que no. */
export async function invalidAssigneeIds(
  db: D1Database,
  ids: string[],
): Promise<string[]> {
  if (ids.length === 0) return [];
  const { results } = await db
    .prepare(
      `SELECT id FROM reviewers
       WHERE revoked_at IS NULL AND is_agent = 0 AND id IN (${ids.map(() => '?').join(',')})`,
    )
    .bind(...ids)
    .all<{ id: string }>();
  const valid = new Set(results.map((row) => row.id));
  return ids.filter((id) => !valid.has(id));
}
