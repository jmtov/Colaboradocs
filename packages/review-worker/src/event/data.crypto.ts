/**
 * Cifrado de los datos personales de los eventos con `DATA_KEY` (secreto del Worker, fuera de la
 * base). AES-GCM por valor, atado a su fila (`context`) para que no se pueda pegar en otra; y un HMAC
 * del teléfono para buscar repetidos. Sin la clave, los datos no se recuperan.
 */
const encoder = new TextEncoder();

export type DataCipher = {
  seal(value: string, context: string): Promise<string>;
  open(sealed: string, context: string): Promise<string>;
  fingerprint(value: string): Promise<string>;
};

const toBase64 = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes));
const fromBase64 = (text: string) =>
  Uint8Array.from(atob(text), (char) => char.charCodeAt(0));

/** Lanza si falta la clave: antes que guardar en claro, no guardar. */
export async function createDataCipher(
  secret: string | undefined,
): Promise<DataCipher> {
  if (!secret || secret.length < 32) {
    throw new Error('Falta DATA_KEY (32 caracteres o más).');
  }
  const master = await crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    'HKDF',
    false,
    ['deriveKey'],
  );
  const derive = (
    info: string,
    algorithm: HmacImportParams | AesKeyGenParams,
    usages: KeyUsage[],
  ) =>
    crypto.subtle.deriveKey(
      {
        name: 'HKDF',
        hash: 'SHA-256',
        salt: new Uint8Array(),
        info: encoder.encode(info),
      },
      master,
      algorithm,
      false,
      usages,
    );
  const sealing = await derive('seal', { name: 'AES-GCM', length: 256 }, [
    'encrypt',
    'decrypt',
  ]);
  const hashing = await derive('phone', { name: 'HMAC', hash: 'SHA-256' }, [
    'sign',
  ]);
  return {
    async seal(value, context) {
      const iv = crypto.getRandomValues(new Uint8Array(12));
      const data = await crypto.subtle.encrypt(
        { name: 'AES-GCM', iv, additionalData: encoder.encode(context) },
        sealing,
        encoder.encode(value),
      );
      return `${toBase64(iv)}.${toBase64(new Uint8Array(data))}`;
    },
    async open(sealed, context) {
      const [iv = '', data = ''] = sealed.split('.');
      const plain = await crypto.subtle.decrypt(
        {
          name: 'AES-GCM',
          iv: fromBase64(iv),
          additionalData: encoder.encode(context),
        },
        sealing,
        fromBase64(data),
      );
      return new TextDecoder().decode(plain);
    },
    async fingerprint(value) {
      const bytes = await crypto.subtle.sign(
        'HMAC',
        hashing,
        encoder.encode(value),
      );
      return toBase64(new Uint8Array(bytes));
    },
  };
}
