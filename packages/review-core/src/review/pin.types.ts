/** Lo que se puede fijar en «Fijados»: documentos, presentaciones y etiquetas. */
export const PIN_KINDS = ['document', 'deck', 'label'] as const;

export type PinKind = (typeof PIN_KINDS)[number];

/** Algo fijado por una persona; el contenido (título, etiquetas…) se lee de su propia lista. */
export type Pin = { kind: PinKind; id: string };

/** Cuántos fijados puede tener una persona. */
export const MAX_PINS = 30;

export function isPinKind(value: string): value is PinKind {
  return (PIN_KINDS as readonly string[]).includes(value);
}
