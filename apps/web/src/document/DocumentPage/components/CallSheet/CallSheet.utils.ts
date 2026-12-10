/**
 * URL del iframe de Jitsi: la sala y el nombre de quien entra, en el fragmento (Jitsi lee
 * `config.*` y `userInfo.*` de ahí; cada valor va como JSON). La pantalla previa se queda:
 * en el celular es donde se da permiso a la cámara y al micrófono.
 */
export function buildCallUrl(roomUrl: string, displayName: string): string {
  const name = encodeURIComponent(JSON.stringify(displayName));
  return `${roomUrl}#userInfo.displayName=${name}&config.disableDeepLinking=true`;
}
