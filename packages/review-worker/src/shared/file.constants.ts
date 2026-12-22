/**
 * Para servir un archivo subido: aunque se abra directo en el navegador, un SVG no ejecuta nada ni carga
 * recursos (dentro de un `<img>` ya no corre código).
 */
export const UPLOADED_FILE_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'Content-Security-Policy':
    "sandbox; default-src 'none'; style-src 'unsafe-inline'",
};
