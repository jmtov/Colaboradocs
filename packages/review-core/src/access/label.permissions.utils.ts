import type { LabelPermission } from '../review/label.types';
import type { Reviewer } from '../review/review.types';
import { can } from './permissions.utils';

/**
 * La única fuente de verdad de quién puede hacer algo **dentro de una etiqueta**: las rutas y la web la
 * llaman, nadie lo decide a mano. Vale si el rol de acceso global de la persona tiene el permiso (un admin
 * los tiene todos) o si un rol que le asignaron en esa etiqueta lo lleva (`held`: los que le dan sus roles ahí, que el servidor lee de la base).
 */
export function canOnLabel(
  viewer: Pick<Reviewer, 'isAdmin' | 'isAgent'>,
  permission: LabelPermission,
  held: readonly LabelPermission[],
): boolean {
  return can(viewer, permission) || held.includes(permission);
}
