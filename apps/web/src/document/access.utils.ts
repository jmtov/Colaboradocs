import type { DocumentAccess } from '@colaboradocs/review-core';

/** «Quién y cuándo»: «Ana · 11 dic 2026, 10:30». Sin fecha, solo el nombre; sin nada, «—». */
export function whoWhen(
  who: { name: string } | null,
  at: string | null,
): string {
  const when = at
    ? new Date(at).toLocaleString('es', {
        dateStyle: 'medium',
        timeStyle: 'short',
      })
    : null;
  return [who?.name, when].filter(Boolean).join(' · ') || '—';
}

/** «Creado por Ana · fecha»; si esa persona ya no existe, «Creado el fecha». */
function credit(
  verb: string,
  who: { name: string } | null,
  at: string | null,
): string {
  return who
    ? `${verb} por ${whoWhen(who, at)}`
    : `${verb} el ${whoWhen(null, at)}`;
}

/** Las líneas de autoría de la página del documento: quién y cuándo lo creó y, si se reemplazó, quién y cuándo lo editó por última vez. */
export function credits(access: DocumentAccess | null | undefined): string[] {
  if (!access) return [];
  return [
    ...(access.createdBy || access.createdAt
      ? [credit('Creado', access.createdBy, access.createdAt)]
      : []),
    ...(access.updatedAt
      ? [credit('Editado', access.updatedBy, access.updatedAt)]
      : []),
  ];
}
