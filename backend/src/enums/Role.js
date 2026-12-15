// Enum de roles de usuario

/**
   * Roles admitidos por la API.
 * @type {Readonly<{ NEIGHBOR: "NEIGHBOR", PRESIDENT: "PRESIDENT" }>}
 */
export const Role = Object.freeze({
  NEIGHBOR: "NEIGHBOR",
  PRESIDENT: "PRESIDENT",
});

/**
   * Lista blanca de valores, congelada, para validaciones y para el middleware `authorizeRoles`.
 * @type {ReadonlyArray<string>}
 */
export const ROLE_VALUES = Object.freeze(Object.values(Role));

/**
   * Comprobar que un valor es un rol válido.
 * @param {unknown} value - Valor a comprobar.
 * @returns {boolean} `true` si es `NEIGHBOR` o `PRESIDENT`.
 */
export function isRole(value) {
  return typeof value === "string" && ROLE_VALUES.includes(value);
}
