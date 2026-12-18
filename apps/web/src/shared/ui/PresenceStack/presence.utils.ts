/** Dónde están: conectados a la plataforma o viendo un documento. */
export type PresenceKind = 'online' | 'document';

const list = new Intl.ListFormat('es', { type: 'conjunction' });

/** «Ana está viendo este documento», «Ana, Luis y Sara están conectados». */
export function presenceText(names: string[], kind: PresenceKind): string {
  const several = names.length > 1;
  const verb = several ? 'están' : 'está';
  const what =
    kind === 'document'
      ? 'viendo este documento'
      : `conectado${several ? 's' : ''}`;
  return `${list.format(names)} ${verb} ${what}`;
}
