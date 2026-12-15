/**
 * Utilidades de formato del frontend.
 *
 * Formatos en español para fechas, horas y etiquetas de los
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
 * Formatea una fecha ISO a `dd/MM/yyyy`.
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
 * Formatea un timestamp a `dd/MM/yyyy HH:mm`.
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
 * Etiqueta de tiempo relativo en español ("hace 3 horas", "ayer").
 *
 * Usa `Intl.RelativeTimeFormat` con `numeric: 'auto'`, que en español
 * produce la forma natural ("ahora", "hace 2 días", "ayer"). El
 * resultado se usa junto a la fecha absoluta, nunca en su lugar.
 *
 * @param {string|number|Date} value - Instante a describir.
 * @param {Date} [now] - Instante de referencia (por defecto, el actual).
 * @returns {string} Texto relativo o cadena vacía si la fecha no es válida.
 */
export function getRelativeTimeLabel(value, now = new Date()) {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const diffMinutes = Math.round((date.getTime() - now.getTime()) / 60000);
  const abs = Math.abs(diffMinutes);
  const rtf = new Intl.RelativeTimeFormat('es', { numeric: 'auto' });
  if (abs < 60) return rtf.format(diffMinutes, 'minute');
  if (abs < 60 * 24) return rtf.format(Math.round(diffMinutes / 60), 'hour');
  if (abs < 60 * 24 * 30) {
    return rtf.format(Math.round(diffMinutes / (60 * 24)), 'day');
  }
  if (abs < 60 * 24 * 365) {
    return rtf.format(Math.round(diffMinutes / (60 * 24 * 30)), 'month');
  }
  return rtf.format(Math.round(diffMinutes / (60 * 24 * 365)), 'year');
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

/** Etiquetas de estado de reunión (enum del backend). */
const MEETING_STATE_LABELS = Object.freeze({
  SCHEDULED: 'Programada',
  IN_PROGRESS: 'En curso',
  CLOSED: 'Cerrada',
  CANCELLED: 'Cancelada',
});

/**
 * Etiqueta en español de un estado de reunión.
 *
 * @param {string} state - Estado del enum del backend.
 * @returns {string} Etiqueta (o el valor crudo si es desconocido).
 */
export function getMeetingStateLabel(state) {
  return MEETING_STATE_LABELS[state] ?? state;
}

/** Etiquetas de asistencia. */
const ATTENDANCE_LABELS = Object.freeze({
  ATTENDING: 'Asistirá',
  NOT_ATTENDING: 'No asistirá',
  // El listado del backend devuelve `COALESCE(…, 'PENDING')` para
  // quien aún no tiene fila: sin etiqueta quedaría el crudo en
  // inglés «PENDING» en la tabla del presidente.
  PENDING: 'Sin confirmar',
});

/**
 * Etiqueta en español de un estado de asistencia.
 *
 * Tiempo futuro porque la confirmación ocurre antes de la junta
 * (el acta posterior es texto libre, no un estado). El backend solo
 * acepta `ATTENDING`/`NOT_ATTENDING`; quien no ha confirmado llega
 * como `null` y se etiqueta "Sin confirmar".
 *
 * @param {string|null} [status] - Estado del enum del backend.
 * @returns {string} Etiqueta (o el valor crudo si es desconocido).
 */
export function getAttendanceStatusLabel(status) {
  if (status === null || status === undefined) return 'Sin confirmar';
  return ATTENDANCE_LABELS[status] ?? status;
}

/** Etiquetas de estado de votación. */
const VOTE_STATUS_LABELS = Object.freeze({
  DRAFT: 'Borrador',
  OPEN: 'Abierta',
  CLOSED: 'Cerrada',
});

/**
 * Etiqueta en español de un estado de votación.
 *
 * @param {string} status - Estado del enum del backend.
 * @returns {string} Etiqueta (o el valor crudo si es desconocido).
 */
export function getVoteStatusLabel(status) {
  return VOTE_STATUS_LABELS[status] ?? status;
}

/** Etiquetas de opción de voto. */
const VOTE_OPTION_LABELS = Object.freeze({
  AGREE: 'A favor',
  DISAGREE: 'En contra',
  NULL: 'En blanco',
});

/**
 * Etiqueta en español de una opción de voto.
 *
 * `NULL` es "voto en blanco" (distinto de la abstención: el backend
 * exige una de las tres opciones como respuesta).
 *
 * @param {string} option - Opción del enum del backend.
 * @returns {string} Etiqueta (o el valor crudo si es desconocido).
 */
export function getVoteOptionLabel(option) {
  return VOTE_OPTION_LABELS[option] ?? option;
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

/**
 * Hoy en formato `YYYY-MM-DD` según el reloj local.
 *
 * Se usa para límites de calendario en la interfaz (fechas pasadas y
 * antelación máxima): la fecha local nunca es anterior a la del
 * servidor (que trabaja en UTC), de modo que no bloquea reservas válidas.
 *
 * @returns {string} Fecha ISO de calendario.
 */
export function todayIso() {
  const date = new Date();
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Suma días a una fecha `YYYY-MM-DD` sin desfases de zona horaria.
 *
 * @param {string} iso - Fecha de partida.
 * @param {number} days - Días a sumar (pueden ser negativos).
 * @returns {string} Fecha resultante en `YYYY-MM-DD`.
 */
export function addDaysIso(iso, days) {
  const [year, month, day] = iso.split('-').map(Number);
  const date = new Date(year, month - 1, day + days);
  const nextYear = date.getFullYear();
  const nextMonth = String(date.getMonth() + 1).padStart(2, '0');
  const nextDay = String(date.getDate()).padStart(2, '0');
  return `${nextYear}-${nextMonth}-${nextDay}`;
}
