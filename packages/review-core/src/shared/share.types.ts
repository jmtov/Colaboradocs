/** Lo que se puede compartir con un enlace sin PIN. */
export const SHARE_KINDS = ['deck'] as const;
export type ShareKind = (typeof SHARE_KINDS)[number];

/** Cuántos días puede durar un enlace; el primero es el de por omisión. */
export const SHARE_DAYS = [30, 7, 90] as const;
export const DEFAULT_SHARE_DAYS = SHARE_DAYS[0];

export function isShareKind(value: string): value is ShareKind {
  return (SHARE_KINDS as readonly string[]).includes(value);
}

/** Un enlace de la lista de quien lo gestiona. Nunca lleva el token: solo se ve al crearlo. */
export type ShareLink = {
  id: string;
  createdAt: string;
  expiresAt: string;
  createdByName: string;
};

/** La respuesta al crear: el único momento en que el enlace completo existe. */
export type CreatedShareLink = { id: string; token: string; expiresAt: string };
