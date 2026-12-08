/**
 * Utilidades de formato del frontend (`formatters.js`).
 *
 * Formatos en español (`es-ES`) para fechas, horas y etiquetas de los
 * enums del backend, según la capa de utilidades de `frontend-rules.md`.
 * Sin librerías de fechas: solo manipulación de las cadenas que ya
 * envía la API (`YYYY-MM-DD`, `HH:mm:ss`) y mapas de etiquetas.
 *
 */

/** Etiquetas de estado de incidencia (enum del backend). */
const ISSUE_STATUS_LABELS = Object.freeze({
  PENDING: 'Pendiente',
  IN_PROGRESS: 'En curso',
  RESOLVED: 'Resuelta',
  REJECTED: 'Rechazada',
});

/** Etiquetas de estado de reserva (enum del backend). */
const BOOKING_STATUS_LABELS = Object.freeze({
  PENDING: 'Pendiente',
  CONFIRMED: 'Confirmada',
  CANCELLED: 'Cancelada',
  REJECTED: 'Rechazada',
});

/** Etiquetas de rol (enum del backend). */
const ROLE_LABELS = Object.freeze({
  NEIGHBOR: 'Vecino',
  PRESIDENT: 'Presidente',
});

/** Etiquetas de prioridad de incidencia (enum del backend). */
const PRIORITY_LABELS = Object.freeze({
  LOW: 'Baja',
  MEDIUM: 'Media',
  HIGH: 'Alta',
  URGENT: 'Urgente',
});

/** Etiquetas de categoría de incidencia (enum del backend). */
const ISSUE_CATEGORY_LABELS = Object.freeze({
  PLUMBING: 'Fontanería',
  ELECTRICAL: 'Electricidad',
  ELEVATOR: 'Ascensor',
  CLEANING: 'Limpieza',
  SECURITY: 'Seguridad',
  OTHER: 'Otro',
});

/**
 * Formatea una fecha ISO (`YYYY-MM-DD` o prefijo de timestamp) a
 * `dd/MM/yyyy`.
 *
 * @param {string} [value] - Cadena de fecha del backend.
 * @returns {string|null} Fecha en español o `null` si no es válida.
 */
export function formatDate(value) {
  if (typeof value !== 'string') return null;
  const iso = value.slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return null;
  const [year, month, day] = iso.split('-');
  return `${day}/${month}/${year}`;
}

/**
 * Extrae la hora `HH:mm` de una cadena `HH:mm:ss`, timestamp con
 * espacio o con `T`.
 *
 * @param {string} [value] - Cadena de hora o timestamp del backend.
 * @returns {string|null} Hora en español o `null` si no hay horas.
 */
export function formatTime(value) {
  if (typeof value !== 'string') return null;
  const match = /(\d{2}:\d{2})/.exec(value);
  return match ? match[1] : null;
}

/**
 * Formatea un timestamp (`YYYY-MM-DD HH:mm:ss` o con `T`) a
 * `dd/MM/yyyy HH:mm`.
 *
 * @param {string} [value] - Cadena de timestamp del backend.
 * @returns {string|null} Fecha y hora en español o `null`.
 */
export function formatDateTime(value) {
  if (typeof value !== 'string') return null;
  const date = formatDate(value);
  const time = formatTime(value);
  if (!date) return null;
  return time ? `${date} ${time}` : date;
}

/**
 * Etiqueta en español de un estado de incidencia.
 *
 * @param {string} status - Estado del enum del backend.
 * @returns {string} Etiqueta (o el valor crudo si es desconocido).
 */
export function getIssueStatusLabel(status) {
  return ISSUE_STATUS_LABELS[status] ?? status;
}

/**
 * Etiqueta en español de una prioridad de incidencia.
 *
 * @param {string} priority - Prioridad del enum del backend.
 * @returns {string} Etiqueta (o el valor crudo si es desconocido).
 */
export function getPriorityLabel(priority) {
  return PRIORITY_LABELS[priority] ?? priority;
}

/**
 * Etiqueta en español de una categoría de incidencia.
 *
 * @param {string} [category] - Categoría del enum del backend.
 * @returns {string|null} Etiqueta, el valor crudo si es desconocida o
 *   `null` si no hay categoría (es anulable).
 */
export function getIssueCategoryLabel(category) {
  if (!category) return null;
  return ISSUE_CATEGORY_LABELS[category] ?? category;
}

/**
 * Etiqueta en español de un estado de reserva.
 *
 * @param {string} status - Estado del enum del backend.
 * @returns {string} Etiqueta (o el valor crudo si es desconocido).
 */
export function getBookingStatusLabel(status) {
  return BOOKING_STATUS_LABELS[status] ?? status;
}

/**
 * Etiqueta en español de un rol.
 *
 * @param {string} [role] - Rol del enum del backend.
 * @returns {string|null} Etiqueta, el valor crudo si es desconocido o
 *   `null` si no hay rol.
 */
export function getRoleLabel(role) {
  if (!role) return null;
  return ROLE_LABELS[role] ?? role;
}
