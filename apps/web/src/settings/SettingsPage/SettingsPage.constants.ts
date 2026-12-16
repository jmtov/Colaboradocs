import type { SettingsPageName } from '@/shared/router/router';

/** Cómo se llama cada sección de Configuración. */
export const SETTINGS_TITLES: Record<SettingsPageName, string> = {
  profile: 'Perfil',
  access: 'Personas',
  labels: 'Roles de etiqueta',
};

/** Las secciones que solo ven los admins. */
export const ADMIN_ONLY_PAGES: SettingsPageName[] = ['access', 'labels'];

/** El lugar de cada sección en los tabs, de izquierda a derecha: decide hacia dónde se desliza el contenido. */
export const SETTINGS_ORDER: Record<SettingsPageName, number> = {
  profile: 0,
  access: 1,
  labels: 2,
};
