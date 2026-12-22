import { LABEL_PERMISSIONS } from '../review/label.constants';
import type { Reviewer } from '../review/review.types';

/**
 * Las acciones del sistema. Un nivel de acceso (rol) es un conjunto de ellas.
 * `labels:admin` es crear, renombrar y borrar las etiquetas (de tareas, documentos y presentaciones), sus grupos
 * y los roles de etiqueta. `label:edit` y `label:assign` son por etiqueta: cambiar su descripción y cambiar
 * quién tiene qué rol en ella (`LABEL_PERMISSIONS`, el catálogo que puede llevar un rol de etiqueta).
 * Globalmente solo los tiene el admin; una persona los recibe en una etiqueta por un rol de etiqueta
 * (ver `canOnLabel`).
 * `events:create` es crear y editar eventos, invitar desde otro y agregar personas nuevas (admins y el agente,
 * que solo escribe: no recibe la lista); no da la lista de
 * asistentes, que solo ven quienes marcan. `events:admin` es el resto: borrar, quién marca y las personas.
 * `documents:create` es crear documentos propios: guardar y descartar sus borradores y publicar uno
 * suyo **nuevo** (las rutas lo acotan por autor; ver `author.permissions.utils.ts`).
 * `documents:read`, `decks:read` y `tasks:own` no las exigen las rutas (basta el PIN);
 * existen para etiquetar las herramientas del manual UTCP y decidir cuáles ve cada rol.
 */
export const PERMISSIONS = [
  'documents:read',
  'documents:create',
  'documents:draft',
  'documents:publish',
  'documents:admin',
  'decks:read',
  'decks:create',
  'decks:draft',
  'decks:publish',
  'decks:admin',
  'themes:admin',
  'events:create',
  'events:admin',
  'tasks:own',
  'tasks:assign',
  'labels:admin',
  ...LABEL_PERMISSIONS,
  'access:admin',
  'space:admin',
] as const;

export type Permission = (typeof PERMISSIONS)[number];

export type Role = 'member' | 'agent' | 'admin';

const MEMBER: readonly Permission[] = [
  'documents:read',
  'documents:create',
  'decks:read',
  'decks:create',
  'tasks:own',
];

/**
 * Qué puede cada rol. `documents:admin` es subir o reemplazar directo y archivar;
 * `decks:admin`, crear, reemplazar o archivar un deck y subir sus archivos.
 * `documents:publish` del agente tiene condiciones que pone la ruta (ver el README).
 */
export const ROLE_PERMISSIONS: Record<Role, readonly Permission[]> = {
  member: MEMBER,
  // El agente no tiene `documents:create` ni `decks:create`: tiene `documents:draft` y `documents:publish`, con sus propias condiciones.
  agent: [
    ...MEMBER.filter(
      (permission) =>
        permission !== 'documents:create' && permission !== 'decks:create',
    ),
    'documents:draft',
    'documents:publish',
    'decks:draft',
    'tasks:assign',
    'events:create',
  ],
  admin: PERMISSIONS,
};

export function roleOf(reviewer: Pick<Reviewer, 'isAdmin' | 'isAgent'>): Role {
  if (reviewer.isAdmin) return 'admin';
  return reviewer.isAgent ? 'agent' : 'member';
}

export function can(
  reviewer: Pick<Reviewer, 'isAdmin' | 'isAgent'>,
  permission: Permission,
): boolean {
  return ROLE_PERMISSIONS[roleOf(reviewer)].includes(permission);
}

type AdminRoute = {
  methods: string[] | '*';
  pattern: RegExp;
  permission: Permission;
  /** Otro permiso que también deja pasar; la ruta luego acota lo que esa persona puede hacer (por autor). */
  authorPermission?: Permission;
};

const READ_WRITE = ['GET', 'PUT'];

/**
 * Qué permiso exige cada ruta `/admin/*`; gana la primera que coincide. Una ruta que
 * no esté aquí no la usa nadie salvo un admin (negar por omisión), y una prueba
 * comprueba que ninguna ruta real quede sin listar.
 */
const ADMIN_ROUTES: AdminRoute[] = [
  // Los borradores propios (lista, ver, guardar, descartar) y publicar uno nuevo: también quien crea.
  // Subir una imagen para un borrador: quien edita borradores (o crea documentos).
  {
    methods: ['POST'],
    pattern: /^(?:\/api)?\/admin\/images(\/upload)?$/,
    permission: 'documents:draft',
    authorPermission: 'documents:create',
  },
  {
    methods: ['GET'],
    pattern: /^(?:\/api)?\/admin\/drafts$/,
    permission: 'documents:draft',
    authorPermission: 'documents:create',
  },
  // Importar un .md como borrador: mismas reglas que guardarlo.
  {
    methods: ['POST'],
    pattern: /^(?:\/api)?\/admin\/documents\/import-markdown$/,
    permission: 'documents:draft',
    authorPermission: 'documents:create',
  },
  {
    methods: READ_WRITE,
    pattern: /^(?:\/api)?\/admin\/documents\/[^/]+\/draft$/,
    permission: 'documents:draft',
    authorPermission: 'documents:create',
  },
  {
    methods: ['DELETE'],
    pattern: /^(?:\/api)?\/admin\/documents\/[^/]+\/draft$/,
    permission: 'documents:admin',
    authorPermission: 'documents:create',
  },
  {
    methods: ['POST'],
    pattern: /^(?:\/api)?\/admin\/documents\/[^/]+\/publish$/,
    permission: 'documents:publish',
    authorPermission: 'documents:create',
  },
  // Quién puede editar un documento: lo cambia quien lo creó (la ruta lo comprueba) o un admin.
  {
    methods: ['PUT'],
    pattern: /^(?:\/api)?\/admin\/documents\/[^/]+\/editors$/,
    permission: 'documents:admin',
    authorPermission: 'documents:create',
  },
  {
    methods: '*',
    pattern: /^(?:\/api)?\/admin\/documents\/[^/]+(\/draft|\/labels)?$/,
    permission: 'documents:admin',
  },
  // Presentaciones: `decks:create` es de cualquier persona; la ruta acota a quien puede editar ese deck
  // (o, al crearlo, a quien tiene `label:content` en la etiqueta con la que nace).
  {
    methods: READ_WRITE,
    pattern: /^(?:\/api)?\/admin\/decks\/[^/]+\/draft$/,
    permission: 'decks:draft',
    authorPermission: 'decks:create',
  },
  {
    methods: ['DELETE'],
    pattern: /^(?:\/api)?\/admin\/decks\/[^/]+\/draft$/,
    permission: 'decks:admin',
    authorPermission: 'decks:create',
  },
  {
    methods: ['POST'],
    pattern: /^(?:\/api)?\/admin\/decks\/[^/]+\/publish$/,
    permission: 'decks:publish',
    authorPermission: 'decks:create',
  },
  {
    methods: ['PUT'],
    pattern: /^(?:\/api)?\/admin\/decks\/[^/]+(\/editors)?$/,
    permission: 'decks:admin',
    authorPermission: 'decks:create',
  },
  {
    methods: '*',
    pattern: /^(?:\/api)?\/admin\/decks\/[^/]+(\/draft|\/labels|\/files\/.*)?$/,
    permission: 'decks:admin',
  },
  // Eventos: crear, editar, invitar desde otro y agregar personas nuevas (también el agente, sin ver asistentes).
  {
    methods: ['POST'],
    pattern: /^(?:\/api)?\/admin\/events(\/[^/]+\/invite)?$/,
    permission: 'events:create',
  },
  {
    methods: ['PATCH'],
    pattern: /^(?:\/api)?\/admin\/events\/[^/]+$/,
    permission: 'events:create',
  },
  {
    methods: ['POST'],
    pattern: /^(?:\/api)?\/admin\/events\/[^/]+\/(materials|people)$/,
    permission: 'events:create',
  },
  {
    methods: ['DELETE'],
    pattern: /^(?:\/api)?\/admin\/events\/[^/]+\/materials\/[^/]+\/[^/]+$/,
    permission: 'events:create',
  },
  // Borrar, quién marca y los datos de las personas: solo admins (marcar va por `/events`, para quien edita).
  {
    methods: '*',
    pattern: /^(?:\/api)?\/admin\/(events|people)(\/.*)?$/,
    permission: 'events:admin',
  },
  {
    methods: '*',
    pattern: /^(?:\/api)?\/admin\/themes(\/.*)?$/,
    permission: 'themes:admin',
  },
  {
    methods: '*',
    pattern: /^(?:\/api)?\/admin\/reviewers(\/.*)?$/,
    permission: 'access:admin',
  },
  {
    methods: '*',
    pattern: /^(?:\/api)?\/admin\/space$/,
    permission: 'space:admin',
  },
  {
    methods: '*',
    pattern: /^(?:\/api)?\/admin\/(labels|label-groups|label-roles)(\/[^/]+)?$/,
    permission: 'labels:admin',
  },
];

/** El permiso que exige una ruta `/admin/*`, o null si no está listada (solo admins). */
export function permissionForAdminRoute(
  method: string,
  path: string,
): Permission | null {
  return adminRoute(method, path)?.permission ?? null;
}

function adminRoute(method: string, path: string): AdminRoute | undefined {
  const verb = method.toUpperCase();
  return ADMIN_ROUTES.find(
    (item) =>
      item.pattern.test(path) &&
      (item.methods === '*' || item.methods.includes(verb)),
  );
}

/** Si `reviewer` puede llamar a esa ruta `/admin/*`. Un admin, a todas. */
export function canUseAdminRoute(
  reviewer: Pick<Reviewer, 'isAdmin' | 'isAgent'>,
  method: string,
  path: string,
): boolean {
  if (reviewer.isAdmin) return true;
  const route = adminRoute(method, path);
  if (!route) return false;
  return (
    can(reviewer, route.permission) ||
    (route.authorPermission !== undefined &&
      can(reviewer, route.authorPermission))
  );
}
