/** Lo que devuelve guardar: si salió bien o, si no, por qué (el formulario lo muestra y no se cierra). */
export type SaveOutcome = { ok: boolean; message?: string | undefined };

/** Qué está mal en cada campo de un formulario; sin claves, todo bien. */
export type FieldErrors<Field extends string> = Partial<Record<Field, string>>;
