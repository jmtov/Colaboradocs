/** Servidor de Jitsi de las llamadas. Prototipo: la instancia pública. */
export const CALL_ORIGIN = 'https://meet.jit.si';

const ROOM_PREFIX = 'colaboradocs-';
const ROOM_HEX_LENGTH = 24;

const encoder = new TextEncoder();

/**
 * Sala de Jitsi de un documento: no sale del id (se adivinaría), sino de una firma con el
 * secreto del Worker. Solo la dan a quien ya entró con su PIN. Estable: la misma para todos.
 */
export async function callRoomName(
  documentId: string,
  secret: string,
): Promise<string> {
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const signature = await crypto.subtle.sign(
    'HMAC',
    key,
    encoder.encode(`call:${documentId}`),
  );
  const hex = [...new Uint8Array(signature)]
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('');
  return `${ROOM_PREFIX}${hex.slice(0, ROOM_HEX_LENGTH)}`;
}
