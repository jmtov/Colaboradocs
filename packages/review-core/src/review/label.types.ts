import type { LABEL_COLORS } from './label.constants';

/** Una etiqueta tal como la lleva un elemento: lista cerrada por instancia, la crean y renombran los admins, y sirve igual a tareas, documentos y presentaciones. */
export type Label = {
  id: string;
  name: string;
};

/** Un color de etiqueta: el `id` de `LABEL_COLORS`. */
export type LabelColorId = (typeof LABEL_COLORS)[number]['id'];

/** Una etiqueta del catálogo: además, el grupo al que pertenece, su descripción, su icono (nombre del registro de iconos) y su color (`null` si no tiene). */
export type CatalogLabel = Label & {
  groupId: string | null;
  description: string | null;
  icon: string | null;
  color: LabelColorId | null;
};

/** Un grupo de etiquetas: ordena el selector y los filtros, y permite filtrar por un grupo entero. */
export type LabelGroup = {
  id: string;
  name: string;
};

/** Lo que se puede etiquetar. */
export type LabelledKind = 'task' | 'document' | 'deck' | 'event';

/** Un permiso que un rol de etiqueta da dentro de esa etiqueta (ver `LABEL_PERMISSIONS`). */
export type LabelPermission =
  | 'label:edit'
  | 'label:assign'
  | 'label:tasks'
  | 'label:content';

/** Un rol de etiqueta (responsable, apoyo…) con los permisos que da dentro de la etiqueta. */
export type LabelRole = {
  id: string;
  name: string;
  permissions: LabelPermission[];
};

/** Quién tiene un rol en una etiqueta. `avatarAt` es la versión de su imagen de perfil (sin ella, no tiene). */
export type LabelAssignment = {
  roleId: string;
  person: { id: string; name: string; avatarAt: string | null };
};

/** Una etiqueta donde la persona tiene algún rol, con el nombre (o nombres) de ese rol. */
export type PersonLabel = {
  id: string;
  name: string;
  icon: string | null;
  color: LabelColorId | null;
  roles: string[];
};

/** La ficha de una persona (la hoja que se abre al tocarla): su dato de rol y las etiquetas donde tiene un rol. */
export type PersonProfile = {
  id: string;
  name: string;
  /** El valor del campo de rol de la instancia (municipio, rol…); null si no se registró. */
  municipality: string | null;
  avatarAt: string | null;
  labels: PersonLabel[];
};

/** Una etiqueta con sus asignaciones y lo que quien pregunta puede hacer en ella. */
export type LabelDetail = CatalogLabel & {
  assignments: LabelAssignment[];
  canEdit: boolean;
  canAssign: boolean;
  /** Gestiona las tareas de la etiqueta y su orden (`label:tasks`). */
  canManageTasks: boolean;
  /** Crea documentos con la etiqueta (`label:content`). */
  canManageContent: boolean;
};
