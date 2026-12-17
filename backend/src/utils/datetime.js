// Normalización de fechas y horas — utilidad compartida.

/** Fecha de calendario `YYYY-MM-DD`. */
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

/** Hora `HH:mm` o `HH:mm:ss`. */
const TIME_PATTERN = /^(\d{2}):(\d{2})(?::(\d{2}))?$/;

/** Fecha y hora con separador ` ` o `T`, segundos y zona opcionales. */
const DATETIME_PATTERN =
  /^(\d{4}-\d{2}-\d{2})[T ](\d{2}):(\d{2})(?::(\d{2}))?(?:\.\d{1,6})?(Z|[+-]\d{2}:?\d{2})?$/;

/**
   * Convertir un `Date` a `YYYY-MM-DD HH:mm:ss` en UTC (formato `DATETIME`).
 * @param {Date} date - Fecha a convertir.
 * @returns {string} Marca de tiempo normalizada.
 */
export function toUtcString(date) {
  return date.toISOString().slice(0, 19).replace("T", " ");
}

/**
   * Marca de tiempo UTC actual, para `confirmed_at` y para comprobar la ventana `opens_at`–`closes_at`.
 * @returns {string} `YYYY-MM-DD HH:mm:ss` en UTC.
 */
export function currentTimestamp() {
  return toUtcString(new Date());
}

/**
   * Comprobar que `YYYY-MM-DD` es una fecha real (rechaza `2026-02-30`) mediante ida y vuelta por `Date.UTC`.
 * @param {string} text - Fecha candidata.
 * @returns {boolean} `true` si es una fecha válida.
 */
export function isValidCalendarDate(text) {
  const match = DATE_PATTERN.exec(text);
  if (!match) return false;

  const year = Number(text.slice(0, 4));
  const month = Number(text.slice(5, 7));
  const day = Number(text.slice(8, 10));
  const probe = new Date(Date.UTC(year, month - 1, day));

  return (
    probe.getUTCFullYear() === year &&
    probe.getUTCMonth() === month - 1 &&
    probe.getUTCDate() === day
  );
}

/**
   * Validar y devolver la fecha en `YYYY-MM-DD`.
 * @param {unknown} value - Valor recibido.
 * @returns {null | string} Fecha normalizada o `null` si no vale.
 */
export function normalizeDate(value) {
  if (typeof value !== "string") return null;
  const text = value.trim();
  return isValidCalendarDate(text) ? text : null;
}

/**
   * Validar y devolver la hora en `HH:mm:ss` (acepta `HH:mm` porque los formularios suelen no llevar segundos).
 * @param {unknown} value - Valor recibido.
 * @returns {null | string} Hora normalizada o `null` si no vale.
 */
export function normalizeTime(value) {
  if (typeof value !== "string") return null;
  const match = TIME_PATTERN.exec(value.trim());
  if (!match) return null;

  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  const seconds = match[3] === undefined ? 0 : Number(match[3]);

  if (hours > 23 || minutes > 59 || seconds > 59) return null;

  return `${match[1]}:${match[2]}:${String(seconds).padStart(2, "0")}`;
}

/**
   * Validar y normalizar una fecha y hora a UTC en `YYYY-MM-DD HH:mm:ss`.
 * @param {unknown} value - Valor recibido.
 * @returns {null | string} Fecha y hora normalizada o `null`.
 */
export function normalizeDateTime(value) {
  if (typeof value !== "string") return null;
  const match = DATETIME_PATTERN.exec(value.trim());
  if (!match) return null;

  const [, datePart, hours, minutes, secondsRaw, zone] = match;

  if (!isValidCalendarDate(datePart)) return null;

  const seconds = secondsRaw ?? "00";
  if (Number(hours) > 23 || Number(minutes) > 59 || Number(seconds) > 59) return null;

  // Con zona horaria: se convierte al instante real y se guarda en UTC. Sin zona: los componentes ya son UTC (la API trabaja en UTC), por lo que no se hacen conversiones.
  if (zone !== undefined) {
    const parsed = new Date(value.trim().replace(" ", "T"));
    if (Number.isNaN(parsed.getTime())) return null;
    return toUtcString(parsed);
  }

  return `${datePart} ${hours}:${minutes}:${seconds}`;
}

/**
   * Normalizar un valor leído de la base de datos (Date de mysql2 o cadena) al formato comparable `YYYY-MM-DD HH:mm:ss`.
 * @param {unknown} value - Valor de `opens_at`/`closes_at`.
 * @returns {null | string} Marca normalizada o `null`.
 */
export function toComparableDateTime(value) {
  if (value === null || value === undefined) return null;
  if (value instanceof Date) return toUtcString(value);
  return normalizeDateTime(value);
}

/**
   * Comprobar `opens_at < closes_at` sobre los valores definitivos (cuerpo + fila guardada) antes de escribir.
 * @param {unknown} opensAt - Apertura candidata.
 * @param {unknown} closesAt - Cierre candidato.
 * @returns {boolean} `true` si el par es válido o está incompleto.
 */
export function isValidWindow(opensAt, closesAt) {
  const opens = toComparableDateTime(opensAt);
  const closes = toComparableDateTime(closesAt);
  if (opens === null || closes === null) return true;
  return opens < closes;
}

/**
   * Devolver una columna `DATE` como `YYYY-MM-DD` en la respuesta JSON (mysql2 la entrega como objeto `Date`).
 * @param {unknown} value - Valor de la fila.
 * @returns {null | string} Fecha en texto o `null`.
 */
export function formatDate(value) {
  if (value === null || value === undefined) return null;
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  if (typeof value === "string") return value.slice(0, 10);
  return null;
}

/**
   * Devolver el rango `[lunes, domingo]` de la semana ISO (lunes–domingo) que contiene una fecha.
 * @param {string} value - Fecha `YYYY-MM-DD`.
 * @returns {{ from: string, to: string }} Fechas `YYYY-MM-DD`.
 */
export function isoWeekRange(value) {
  // Mediodía UTC: evita el salto de día entre zonas horarias.
  const date = new Date(`${value}T12:00:00Z`);
  const day = date.getUTCDay(); // 0 = domingo
  const offsetToMonday = day === 0 ? -6 : 1 - day;

  const monday = new Date(date);
  monday.setUTCDate(date.getUTCDate() + offsetToMonday);
  const sunday = new Date(monday);
  sunday.setUTCDate(monday.getUTCDate() + 6);

  return {
    from: monday.toISOString().slice(0, 10),
    to: sunday.toISOString().slice(0, 10),
  };
}

/**
   * Devolver una columna `TIME` como `HH:mm:ss`.
 * @param {unknown} value - Valor de la fila.
 * @returns {null | string} Hora en texto o `null`.
 */
export function formatTime(value) {
  if (value === null || value === undefined) return null;
  if (value instanceof Date) return value.toISOString().slice(11, 19);
  if (typeof value === "string") {
    const match = TIME_PATTERN.exec(value.trim());
    if (match) return `${match[1]}:${match[2]}:${match[3] ?? "00"}`;
    return value;
  }
  return null;
}

/**
 * ¿El horario de inicio de una junta ya ha pasado? (fecha UTC + hora local; igual = pasado).
 * @param {string|null} date - Fecha `YYYY-MM-DD` ya normalizada.
 * @param {string|null} startTime - Hora `HH:mm[:ss]` ya normalizada.
 * @returns {boolean} `true` si el horario de inicio ya venció.
 */
export function isSchedulePast(date, startTime) {
  if (typeof date !== "string" || typeof startTime !== "string") return false;
  const today = formatDate(new Date());
  if (date < today) return true;
  if (date > today) return false;
  const match = /^(\d{2}):(\d{2})/.exec(startTime);
  if (!match) return false;
  const now = new Date();
  return (
    Number(match[1]) * 60 + Number(match[2]) <=
    now.getHours() * 60 + now.getMinutes()
  );
}
