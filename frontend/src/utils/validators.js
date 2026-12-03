/**
 * Validadores y normalizadores de valores sin dependencia de la UI.
 *
 * Se usa desde las guardas de rutas (`ProtectedRoute`) para decidir a dónde
 * puede navegar la aplicación después de un inicio de sesión, de modo que un
 * parámetro manipulado nunca convierta la redirección en un destino externo.
 */

/** Longitud máxima admitida para un destino de redirección. */
const MAX_REDIRECT_LENGTH = 2048;

/**
 * Devuelve una ruta **interna** segura o `/` si el valor no lo es.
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

export default { sanitizeInternalPath };
