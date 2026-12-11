import type {
  CatalogLabel,
  Label,
  LabelGroup,
  LabelledKind,
} from '@colaboradocs/review-core';

type CatalogRow = {
  id: string;
  name: string;
  group_id: string | null;
  description: string | null;
  icon: string | null;
  color: string | null;
};

const toCatalogLabel = (row: CatalogRow): CatalogLabel => ({
  id: row.id,
  name: row.name,
  groupId: row.group_id,
  description: row.description,
  icon: row.icon,
  color: row.color as CatalogLabel['color'],
});

/** Las etiquetas, por nombre. */
export async function listLabels(db: D1Database): Promise<CatalogLabel[]> {
  const { results } = await db
    .prepare(
      'SELECT id, name, group_id, description, icon, color FROM labels ORDER BY name COLLATE NOCASE',
    )
    .all<CatalogRow>();
  return results.map(toCatalogLabel);
}

export async function findLabel(
  db: D1Database,
  id: string,
): Promise<CatalogLabel | null> {
  const row = await db
    .prepare(
      'SELECT id, name, group_id, description, icon, color FROM labels WHERE id = ?',
    )
    .bind(id)
    .first<CatalogRow>();
  return row ? toCatalogLabel(row) : null;
}

export async function labelExists(
  db: D1Database,
  id: string,
): Promise<boolean> {
  return (await findLabel(db, id)) !== null;
}

/** Los ids de `ids` que no existen en el catálogo (vacío si todos existen). */
export async function missingLabelIds(
  db: D1Database,
  ids: string[],
): Promise<string[]> {
  if (ids.length === 0) return [];
  const { results } = await db
    .prepare(
      `SELECT id FROM labels WHERE id IN (${ids.map(() => '?').join(',')})`,
    )
    .bind(...ids)
    .all<{ id: string }>();
  const found = new Set(results.map((row) => row.id));
  return ids.filter((id) => !found.has(id));
}

export async function insertLabel(
  db: D1Database,
  label: CatalogLabel,
  nowIso: string,
): Promise<void> {
  await db
    .prepare(
      'INSERT INTO labels (id, name, group_id, created_at) VALUES (?, ?, ?, ?)',
    )
    .bind(label.id, label.name, label.groupId, nowIso)
    .run();
}

/** Cambia lo que traiga `change` de la etiqueta (descripción, icono, color); `null` lo quita. */
export async function setLabelDetails(
  db: D1Database,
  id: string,
  change: {
    description?: string | null;
    icon?: string | null;
    color?: string | null;
  },
): Promise<void> {
  const columns = (['description', 'icon', 'color'] as const).filter(
    (key) => change[key] !== undefined,
  );
  if (columns.length === 0) return;
  await db
    .prepare(
      `UPDATE labels SET ${columns.map((key) => `${key} = ?`).join(', ')} WHERE id = ?`,
    )
    .bind(...columns.map((key) => change[key] ?? null), id)
    .run();
}

/** Guarda la etiqueta ya cambiada (nombre y grupo). */
export async function updateLabel(
  db: D1Database,
  label: CatalogLabel,
): Promise<void> {
  await db
    .prepare('UPDATE labels SET name = ?, group_id = ? WHERE id = ?')
    .bind(label.name, label.groupId, label.id)
    .run();
}

/** Los grupos de etiquetas, por nombre. */
export async function listLabelGroups(db: D1Database): Promise<LabelGroup[]> {
  const { results } = await db
    .prepare('SELECT id, name FROM label_groups ORDER BY name COLLATE NOCASE')
    .all<LabelGroup>();
  return results;
}

export async function findLabelGroup(
  db: D1Database,
  id: string,
): Promise<LabelGroup | null> {
  return db
    .prepare('SELECT id, name FROM label_groups WHERE id = ?')
    .bind(id)
    .first<LabelGroup>();
}

export async function insertLabelGroup(
  db: D1Database,
  group: LabelGroup,
  nowIso: string,
): Promise<void> {
  await db
    .prepare('INSERT INTO label_groups (id, name, created_at) VALUES (?, ?, ?)')
    .bind(group.id, group.name, nowIso)
    .run();
}

export async function renameLabelGroup(
  db: D1Database,
  id: string,
  name: string,
): Promise<void> {
  await db
    .prepare('UPDATE label_groups SET name = ? WHERE id = ?')
    .bind(name, id)
    .run();
}

/** Borra el grupo y deja sin grupo a sus etiquetas (que siguen existiendo). Una sola transacción. */
export async function deleteLabelGroup(
  db: D1Database,
  id: string,
): Promise<void> {
  await db.batch([
    db.prepare('UPDATE labels SET group_id = NULL WHERE group_id = ?').bind(id),
    db.prepare('DELETE FROM label_groups WHERE id = ?').bind(id),
  ]);
}

/** Borra la etiqueta, suelta lo que la llevaba (que sigue existiendo, sin ella) y sus asignaciones. Una sola transacción. */
export async function deleteLabel(db: D1Database, id: string): Promise<void> {
  await db.batch([
    db.prepare('DELETE FROM item_labels WHERE label_id = ?').bind(id),
    db.prepare('DELETE FROM label_assignments WHERE label_id = ?').bind(id),
    db.prepare('DELETE FROM labels WHERE id = ?').bind(id),
  ]);
}

/**
 * Las etiquetas de cada elemento de un tipo, por nombre: `Map` de id del elemento a sus etiquetas
 * (los que no llevan no aparecen). Con `ids`, solo esos; sin ellos, todos los de ese tipo.
 */
export async function labelsByItem(
  db: D1Database,
  kind: LabelledKind,
  ids?: string[],
): Promise<Map<string, Label[]>> {
  // D1 limita los parámetros de una consulta: con muchos ids se pide todo el tipo y se filtra aquí.
  const byIds = ids !== undefined && ids.length > 0 && ids.length <= 80;
  const { results } = await db
    .prepare(
      `SELECT il.item_id, l.id, l.name
       FROM item_labels il JOIN labels l ON l.id = il.label_id
       WHERE il.kind = ?${byIds ? ` AND il.item_id IN (${ids.map(() => '?').join(',')})` : ''}
       ORDER BY l.name COLLATE NOCASE`,
    )
    .bind(kind, ...(byIds ? ids : []))
    .all<{ item_id: string; id: string; name: string }>();
  const map = new Map<string, Label[]>();
  for (const row of results) {
    const list = map.get(row.item_id) ?? [];
    list.push({ id: row.id, name: row.name });
    map.set(row.item_id, list);
  }
  return map;
}

/** Las sentencias que dejan a un elemento con exactamente esas etiquetas: para ir en un `batch`. */
export function setItemLabelsStatements(
  db: D1Database,
  kind: LabelledKind,
  itemId: string,
  labelIds: string[],
): D1PreparedStatement[] {
  // Solo se borran las que ya no lleva y se ignoran las que ya tenía: así una etiqueta que se conserva
  // conserva también su lugar en la lista de la etiqueta (`position`).
  const dropped =
    labelIds.length === 0
      ? db
          .prepare('DELETE FROM item_labels WHERE kind = ? AND item_id = ?')
          .bind(kind, itemId)
      : db
          .prepare(
            `DELETE FROM item_labels WHERE kind = ? AND item_id = ? AND label_id NOT IN (${labelIds.map(() => '?').join(',')})`,
          )
          .bind(kind, itemId, ...labelIds);
  return [
    dropped,
    ...labelIds.map((labelId) =>
      db
        .prepare(
          'INSERT OR IGNORE INTO item_labels (kind, item_id, label_id) VALUES (?, ?, ?)',
        )
        .bind(kind, itemId, labelId),
    ),
  ];
}

/** Deja a un elemento con exactamente esas etiquetas (la lista vacía se las quita todas). */
export async function setItemLabels(
  db: D1Database,
  kind: LabelledKind,
  itemId: string,
  labelIds: string[],
): Promise<void> {
  await db.batch(setItemLabelsStatements(db, kind, itemId, labelIds));
}

/** Los ids de los elementos de un tipo que llevan esa etiqueta. */
export async function itemIdsWithLabel(
  db: D1Database,
  kind: LabelledKind,
  labelId: string,
): Promise<Set<string>> {
  const { results } = await db
    .prepare('SELECT item_id FROM item_labels WHERE kind = ? AND label_id = ?')
    .bind(kind, labelId)
    .all<{ item_id: string }>();
  return new Set(results.map((row) => row.item_id));
}
