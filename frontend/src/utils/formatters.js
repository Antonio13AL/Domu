/**
 * Utilidades de formato del frontend.
 */

/** Etiquetas de estado de incidencia (enum del backend). */
const ISSUE_STATUS_LABELS = Object.freeze({
  PENDING: 'Pendiente',
  IN_PROGRESS: 'En curso',
  RESOLVED: 'Resuelta',
  REJECTED: 'Rechazada',
});

/** Etiquetas de estado de reserva (enum del backend: tres estados). */
const BOOKING_STATUS_LABELS = Object.freeze({
  IN_PROGRESS: 'En curso',
  COMPLETED: 'Completada',
  CANCELLED: 'Cancelada',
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
 * Extrae la hora `HH:mm` de una cadena `HH:mm:ss` o timestamp.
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
 * Etiqueta de tiempo relativo en español ("hace 3 horas", "ayer").
 *
 * @param {string|number|Date} value - Instante a describir.
 * @param {Date} [now] - Instante de referencia (por defecto, el actual).
 * @returns {string} Texto relativo o cadena vacía si la fecha no es válida.
 */
export function getRelativeTimeLabel(value, now = new Date()) {
  // La marca del backend es UTC naive: se interpreta como UTC para que la diferencia relativa no se desplace en otra zona.
  let parsed = value;
  if (typeof value === 'string') {
    let iso = value.includes('T') ? value : value.replace(' ', 'T');
    if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(iso)) iso += ':00';
    if (!/Z$|[+-]\d{2}:?\d{2}$/.test(iso)) iso += 'Z';
    parsed = iso;
  }
  const date = parsed instanceof Date ? parsed : new Date(parsed);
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
 * @returns {string|null} Etiqueta, el valor crudo si es desconocida o `null` si no hay categoría (es anulable).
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
  COMPLETED: 'Completada',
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
  // El listado del backend devuelve `COALESCE(…, 'PENDING')` para quien aún no tiene fila: sin etiqueta quedaría el crudo en inglés «PENDING» en la tabla del presidente.
  PENDING: 'Sin confirmar',
});

/**
 * Etiqueta en español de un estado de asistencia.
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
 * @returns {string|null} Etiqueta, el valor crudo si es desconocido o `null` si no hay rol.
 */
export function getRoleLabel(role) {
  if (!role) return null;
  return ROLE_LABELS[role] ?? role;
}

/**
 * Hoy en formato `YYYY-MM-DD` según el reloj local.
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

/**
 * Marca del backend (UTC naive o ISO con zona) a `yyyy-MM-dd HH:mm:ss`
 *
 * @param {string} value - Marca del backend.
 * @returns {string|null} Marca local o `null` si no es reconocible.
 */
export function toLocalStamp(value) {
  if (typeof value !== 'string' || value === '') return null;
  let iso = value.includes('T') ? value : value.replace(' ', 'T');
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(iso)) iso += ':00';
  if (!/Z$|[+-]\d{2}:?\d{2}$/.test(iso)) iso += 'Z';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  const hours = String(date.getHours()).padStart(2, '0');
  const minutes = String(date.getMinutes()).padStart(2, '0');
  const seconds = String(date.getSeconds()).padStart(2, '0');
  return `${year}-${month}-${day} ${hours}:${minutes}:${seconds}`;
}
/**
 * Fila con fecha y horas convertidas de UTC a hora local (patrón
 *
 * @param {object|null} row - Fila del backend.
 * @param {Object} [keys] - Nombres de columna de la fila.
 * @param {string} [keys.dateKey] - Columna de fecha (`date`, `booking_date`…).
 * @param {string} [keys.startKey] - Columna de hora de inicio.
 * @param {string} [keys.endKey] - Columna de hora de fin.
 * @returns {object|null} Fila en hora local o el valor original.
 */
export function toLocalSchedule(row, keys = {}) {
  const {
    dateKey = 'date',
    startKey = 'start_time',
    endKey = 'end_time',
  } = keys;
  if (!row || typeof row[dateKey] !== 'string') return row;
  const start = toLocalStamp(`${row[dateKey]}T${row[startKey] ?? '00:00'}`);
  if (!start) return row;
  const end = toLocalStamp(`${row[dateKey]}T${row[endKey] ?? '00:00'}`);
  return {
    ...row,
    [dateKey]: start.slice(0, 10),
    [startKey]: start.slice(11, 19),
    [endKey]: end ? end.slice(11, 19) : row[endKey],
    created_at: row.created_at
      ? toLocalStamp(row.created_at) ?? row.created_at
      : row.created_at,
    updated_at: row.updated_at
      ? toLocalStamp(row.updated_at) ?? row.updated_at
      : row.updated_at,
  };
}
/**
 * Votación con `opens_at`/`closes_at`/`created_at`/`updated_at`
 *
 * @param {object|null} vote - Votación del backend.
 * @returns {object|null} Votación en hora local o el valor original.
 */
export function toLocalVote(vote) {
  if (!vote) return vote;
  const stamp = (v) => (v ? toLocalStamp(v) ?? v : v);
  return {
    ...vote,
    opens_at: stamp(vote.opens_at),
    closes_at: stamp(vote.closes_at),
    created_at: stamp(vote.created_at),
    updated_at: stamp(vote.updated_at),
  };
}
/**
 * Fila con `created_at`/`updated_at` convertidos de UTC a hora local
 *
 * @param {object|null} row - Fila del backend.
 * @returns {object|null} Fila en hora local o el valor original.
 */
export function toLocalTimestamps(row) {
  if (!row) return row;
  return {
    ...row,
    created_at: row.created_at
      ? toLocalStamp(row.created_at) ?? row.created_at
      : row.created_at,
    updated_at: row.updated_at
      ? toLocalStamp(row.updated_at) ?? row.updated_at
      : row.updated_at,
  };
}
/**
 * Fecha y hora LOCALES del formulario a `{date, time}` en UTC para el backend.
 *
 * @param {string} dateStr - `YYYY-MM-DD` local.
 * @param {string} timeStr - `HH:mm[:ss]` local.
 * @returns {{date: string, time: string}} Partes en UTC.
 */
export function toUtcSchedule(dateStr, timeStr) {
  const iso = new Date(`${dateStr}T${timeStr}`).toISOString();
  return { date: iso.slice(0, 10), time: iso.slice(11, 19) };
}
