/**
 * Resolución de destinos y permisos por rol (`NEIGHBOR` / `PRESIDENT`).
 */

/** Roles válidos del enum del backend (`Role`). */
export const ROLES = Object.freeze({
  NEIGHBOR: 'NEIGHBOR',
  PRESIDENT: 'PRESIDENT',
});

/**
 * Destino por defecto de cada rol tras iniciar sesión o entrar a la aplicación.
 *
 * @param {string|null} [role] - Rol del usuario (`NEIGHBOR` | `PRESIDENT`).
 * @returns {string} Ruta interna de destino; `/` si el rol es desconocido.
 */
export function resolveHomePath(role) {
  if (role === ROLES.PRESIDENT) return '/';
  if (role === ROLES.NEIGHBOR) return '/';
  return '/';
}

/**
 * Indica si un rol está entre los admitidos por una ruta o recurso.
 *
 * @param {string|null} role - Rol del usuario.
 * @param {readonly string[]} [allowedRoles] - Lista blanca de roles.
 * @returns {boolean} `true` si el rol está permitido.
 */
export function isRoleAllowed(role, allowedRoles) {
  return Array.isArray(allowedRoles) && allowedRoles.includes(role);
}

export default { ROLES, resolveHomePath, isRoleAllowed };
