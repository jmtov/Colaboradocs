export const MAX_EVENT_NAME_LENGTH = 120;
export const MAX_EVENT_PLACE_LENGTH = 120;
export const MAX_EVENT_LINK_LENGTH = 500;
export const MAX_EVENT_DESCRIPTION_LENGTH = 1000;
export const MAX_EVENT_GUESTS_AT_ONCE = 500;
/** Cuántas personas se agregan de una vez a un evento (el agente las manda en lote). */
export const MAX_GUESTS_PER_BATCH = 50;
/** La parte de la dirección de inscripción que sale del nombre del evento. */
export const MAX_EVENT_SLUG_LENGTH = 60;
/** Nombre, barrio o vereda y municipio de un asistente. */
export const MAX_GUEST_TEXT_LENGTH = 80;
export const MIN_PHONE_DIGITS = 7;
export const MAX_PHONE_DIGITS = 15;

/** Inscripción pública: envíos por conexión en una hora y pendientes a la vez por evento. */
export const MAX_SIGNUPS_PER_IP = 5;
export const SIGNUP_WINDOW_MS = 60 * 60 * 1000;
export const MAX_PENDING_SIGNUPS = 200;
/** Las fechas de los eventos se leen en esta zona: deciden cuándo cierran inscripción y enlaces. */
export const EVENT_TIME_ZONE = 'America/Bogota';
