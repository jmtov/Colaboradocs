/** Lo que tiene creador, editores e historial propios. */
export type ResourceType = 'document' | 'deck' | 'event';

/** De qué se guarda historial (una fila de `audit_events` dice a cuál se refiere). */
export type AuditEntityKind = 'task' | ResourceType;

/** Un cambio: el campo, el valor de antes y el de después como texto (`null` si no había). */
export type AuditChange = {
  field: string;
  from: string | null;
  to: string | null;
};
