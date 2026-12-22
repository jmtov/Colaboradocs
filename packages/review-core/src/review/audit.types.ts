/** Lo que tiene creador, editores e historial propios. */
export type ResourceType = 'document' | 'deck' | 'event';

/** De qué se guarda historial (una fila de `audit_events` dice a cuál se refiere). */
export type AuditEntityKind =
  | 'task'
  | ResourceType
  /** Una persona con acceso: admin, dispositivos, PIN, eliminación. */
  | 'reviewer'
  /** Quién tiene qué rol en una etiqueta. */
  | 'label'
  /** Un rol de etiqueta y sus permisos. */
  | 'label_role';

/** Quién hizo un cambio y cuándo: va en el mismo lote que el cambio. */
export type AuditStamp = { actorId: string; at: string };

/** Un cambio: el campo, el valor de antes y el de después como texto (`null` si no había). */
export type AuditChange = {
  field: string;
  from: string | null;
  to: string | null;
};
