/** Cuántas personas y etiquetas caben, en total, como editoras de un documento. */
export const MAX_DOCUMENT_EDITORS = 30;

/** Quién edita un documento, además de admins y de quien lo creó: personas, y quienes tengan `label:content` en esas etiquetas. */
export type DocumentEditors = {
  people: { id: string; name: string; avatarAt: string | null }[];
  labelIds: string[];
};

/** Lo que quien mira puede hacer con un documento y la lista de quienes lo editan. */
export type DocumentAccess = {
  /** Edita el documento (admin, quien lo creó, editor o con `label:content` en una etiqueta editora). */
  canEdit: boolean;
  /** Cambia la lista de editores (admin o quien lo creó). */
  canManage: boolean;
  createdBy: { id: string; name: string } | null;
  createdAt: string | null;
  /** Quién publicó por última vez un reemplazo y cuándo (del historial); null si nunca se reemplazó. */
  updatedBy: { id: string; name: string } | null;
  updatedAt: string | null;
  editors: DocumentEditors;
};
