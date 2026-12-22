/**
 * Cada invitación nace con una versión de enlace al azar: quitar a alguien y volver a invitarle no revive
 * un enlace anterior. Las filas que ya había conservan la suya.
 */
export const NEW_LINK_VERSION = '(abs(random()) % 1000000000) + 2';
