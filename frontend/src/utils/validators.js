/**
 * Validadores y normalizadores de valores sin dependencia de la UI.
 *
 * Se usa desde las guardas de rutas (`ProtectedRoute`) para decidir a dónde
 * puede navegar la aplicación después de un inicio de sesión, de modo que un
 * parámetro manipulado nunca convierta la redirección en un destino externo.
 * También valida el formulario de incidencias en cliente (alta y edición),
 * con las mismas reglas que el backend.
 *
 * También agrupa la validación de formularios del cliente, con las mismas
 * restricciones y mensajes que el backend (regla del proyecto: las reglas de
 * validación viven aquí, no en las vistas).
 */

/** Longitud máxima del título de una reunión (espejo de `MeetingModel`). */
const MEETING_TITLE_MAX_LENGTH = 200;

/**
 * Comprueba una fecha calendario real con formato `YYYY-MM-DD`.
 *
 * Valida el mes y el día contra el calendario (rechaza `2026-02-30`),
 * igual que `normalizeDate` del backend.
 *
 * @param {unknown} value - Candidato a fecha.
 * @returns {boolean} `true` si es una fecha válida.
 */
function isCalendarDate(value) {
  if (typeof value !== 'string') return false;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim());
  if (!match) return false;
  const [, year, month, day] = match.map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

/**
 * Comprueba una hora con formato `HH:mm` o `HH:mm:ss` y rangos válidos.
 *
 * Espejo de `normalizeTime` del backend: rechaza horas > 23, minutos
 * > 59 y segundos > 59.
 *
 * @param {unknown} value - Candidato a hora.
 * @returns {boolean} `true` si es una hora válida.
 */
function isClockTime(value) {
  if (typeof value !== 'string') return false;
  const match = /^(\d{2}):(\d{2})(?::(\d{2}))?$/.exec(value.trim());
  if (!match) return false;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  // `match[3]` es `undefined` en `HH:mm`: convertirlo con `Number`
  // daría `NaN` y `NaN ?? 0` no es `0` (?? solo cubre null/undefined).
  const seconds = match[3] === undefined ? 0 : Number(match[3]);
  return hours <= 23 && minutes <= 59 && seconds <= 59;
}

/**
 * Convierte `HH:mm[:ss]` a segundos desde medianoche para comparar.
 *
 * @param {string} value - Hora válida (ya verificada con `isClockTime`).
 * @returns {number} Segundos desde medianoche.
 */
function toSeconds(value) {
  const [hours, minutes, seconds = '0'] = value.trim().split(':');
  return Number(hours) * 3600 + Number(minutes) * 60 + Number(seconds);
}

/**
 * Valida el formulario de creación de reunión con las mismas reglas
 * y mensajes que `MeetingModel.validateMeetingCreate` del backend.
 *
 * `agenda` no se valida aquí: es opcional y su límite de longitud
 * lo impone el propio control (`maxLength` en el `Textarea`).
 *
 * @param {Object} [form] - Valores del formulario.
 * @param {string} [form.title] - Título (obligatorio, ≤ 200 tras recortar).
 * @param {string} [form.date] - Fecha `YYYY-MM-DD` de calendario real.
 * @param {string} [form.start_time] - Hora de inicio `HH:mm[:ss]`.
 * @param {string} [form.end_time] - Hora de finalización `HH:mm[:ss]`.
 * @returns {Object<string, string>} Errores por campo (vacío si es válido).
 */
export function validateMeetingForm({ title, date, start_time, end_time } = {}) {
  const errors = {};
  const trimmedTitle = typeof title === 'string' ? title.trim() : '';

  if (trimmedTitle === '') {
    errors.title = 'El título es obligatorio.';
  } else if (trimmedTitle.length > MEETING_TITLE_MAX_LENGTH) {
    errors.title = `El título no puede superar los ${MEETING_TITLE_MAX_LENGTH} caracteres.`;
  }

  if (!isCalendarDate(date)) {
    errors.date = 'La fecha debe ser una fecha válida con formato YYYY-MM-DD.';
  }

  if (!isClockTime(start_time)) {
    errors.start_time = 'La hora de inicio debe tener formato HH:mm o HH:mm:ss.';
  }

  if (!isClockTime(end_time)) {
    errors.end_time = 'La hora de finalización debe tener formato HH:mm o HH:mm:ss.';
  } else if (isClockTime(start_time) && toSeconds(end_time) <= toSeconds(start_time)) {
    errors.end_time = 'La hora de finalización debe ser posterior a la de inicio.';
  }

  return errors;
}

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

export default { sanitizeInternalPath, validateIssueForm, validateMeetingForm };
