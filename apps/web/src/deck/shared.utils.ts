/** La página de un enlace compartido: `/compartido#<token>`. El token va tras `#`, así no llega al servidor ni a su registro ni a otra página como origen. */
export function sharePath(token: string): string {
  return `/compartido#${token}`;
}

/** El token de la dirección actual, si es una de enlace compartido. */
export function sharedToken(
  pathname: string,
  hash: string,
): string | undefined {
  if (!/^\/compartido\/?$/.test(pathname)) return undefined;
  return hash.replace(/^#/, '');
}

/** Dónde pedir cada archivo en un enlace: el de la presentación o la fuente de su tema. */
export function sharedFilePath(path: string): string {
  return `deck/${path}`;
}

export function sharedFontPath(file: string): string {
  return `theme/${file}`;
}
