/** Las dos páginas que se abren sin PIN. */
export type PublicRoute =
  | { kind: 'signup'; eventId: string }
  | { kind: 'invite'; token: string };

export function signupPath(eventId: string): string {
  return `/inscripcion/${encodeURIComponent(eventId)}`;
}

/** El token va tras `#`: el navegador no lo manda al servidor ni queda en sus registros. */
export function invitePath(token: string): string {
  return `/invitacion#${token}`;
}

export function publicRoute(
  pathname: string,
  hash: string,
): PublicRoute | undefined {
  const signup = /^\/inscripcion\/([a-z0-9-]+)\/?$/.exec(pathname);
  if (signup) return { kind: 'signup', eventId: signup[1] ?? '' };
  if (/^\/invitacion\/?$/.test(pathname)) {
    return { kind: 'invite', token: hash.replace(/^#/, '') };
  }
  return undefined;
}
