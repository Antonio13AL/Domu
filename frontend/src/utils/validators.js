/**
 * Validadores y normalizadores de valores sin dependencia de la UI.
 *
 * Se usa desde las guardas de rutas (`ProtectedRoute`) para decidir a dónde
 * puede navegar la aplicación después de un inicio de sesión, de modo que un
 * parámetro manipulado nunca convierta la redirección en un destino externo.
 * También valida el formulario de incidencias en cliente (alta y edición),
 * con las mismas reglas que el backend.
 */

/** Longitud máxima admitida para un destino de redirección. */
const MAX_REDIRECT_LENGTH = 2048;

/** Longitudes de los campos de incidencia (las fija el backend). */
export const ISSUE_MAX_TITLE = 200;
export const ISSUE_MAX_DESCRIPTION = 5000;

/**
 * Devuelve una ruta interna segura o `/` si el valor no lo es.
 *
 * Una ruta es interna si empieza por `/` (no por `//` ni `/\`, que el
 * navegador resolvería como protocolo relativo), no contiene segmentos `..`
 * y no supera la longitud máxima. Cualquier otro caso (`undefined`, `null`,
 * una URL absoluta, `javascript:`, etc.) se descarta.
 *
 * @param {unknown} value - Valor candidato (normalmente `location.state.from`).
 * @returns {string} Ruta interna normalizada; `/` cuando no es válida.
 *
 * @example
 * sanitizeInternalPath('/issues?estado=PENDING'); // '/issues?estado=PENDING'
 * sanitizeInternalPath('https://evil.example');   // '/'
 * sanitizeInternalPath('//evil.example');         // '/'
 */
export function sanitizeInternalPath(value) {
  if (typeof value !== 'string') return '/';

  const path = value.trim();
  if (!path || path.length > MAX_REDIRECT_LENGTH) return '/';
  if (!path.startsWith('/')) return '/';
  // Rutas de protocolo relativo: `//host` y `/\host`.
  if (path.startsWith('//') || path.startsWith('/\\')) return '/';
  // Evita salir del árbol de rutas con segmentos de navegación.
  if (path.split('/').some((segment) => segment === '..')) return '/';

  return path;
}

/**
 * Valida el formulario de incidencias en cliente (alta y edición).
 *
 * Reglas espejo del backend: título y descripción obligatorios y con
 * tope de longitud; categoría y prioridad las valida el servidor.
 *
 * @param {{title: string, description: string}} values - Valores crudos.
 * @returns {Record<string, string>} Errores por campo (vacío si es válido).
 */
export function validateIssueForm({ title, description }) {
  const errors = {};
  if (!title.trim()) {
    errors.title = 'El título es obligatorio.';
  } else if (title.trim().length > ISSUE_MAX_TITLE) {
    errors.title = `El título no puede superar los ${ISSUE_MAX_TITLE} caracteres.`;
  }
  if (!description.trim()) {
    errors.description = 'La descripción es obligatoria.';
  } else if (description.length > ISSUE_MAX_DESCRIPTION) {
    errors.description = `La descripción no puede superar los ${ISSUE_MAX_DESCRIPTION} caracteres.`;
  }
  return errors;
}

export default { sanitizeInternalPath, validateIssueForm };
