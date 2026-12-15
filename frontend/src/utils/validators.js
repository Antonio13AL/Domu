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

import { addDaysIso, todayIso } from "./formatters.js";
import {
  BOOKING_MAX_ADVANCE_DAYS,
  BOOKING_MAX_DURATION_MINUTES,
  BOOKING_MIN_DURATION_MINUTES,
} from "./constants.js";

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
  if (typeof value !== "string") return false;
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
  if (typeof value !== "string") return false;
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
  const [hours, minutes, seconds = "0"] = value.trim().split(":");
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
export function validateMeetingForm({
  title,
  date,
  start_time,
  end_time,
} = {}) {
  const errors = {};
  const trimmedTitle = typeof title === "string" ? title.trim() : "";

  if (trimmedTitle === "") {
    errors.title = "El título es obligatorio.";
  } else if (trimmedTitle.length > MEETING_TITLE_MAX_LENGTH) {
    errors.title = `El título no puede superar los ${MEETING_TITLE_MAX_LENGTH} caracteres.`;
  }

  if (!isCalendarDate(date)) {
    errors.date = "La fecha debe ser una fecha válida con formato YYYY-MM-DD.";
  }

  if (!isClockTime(start_time)) {
    errors.start_time =
      "La hora de inicio debe tener formato HH:mm o HH:mm:ss.";
  }

  if (!isClockTime(end_time)) {
    errors.end_time =
      "La hora de finalización debe tener formato HH:mm o HH:mm:ss.";
  } else if (
    isClockTime(start_time) &&
    toSeconds(end_time) <= toSeconds(start_time)
  ) {
    errors.end_time =
      "La hora de finalización debe ser posterior a la de inicio.";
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
  if (typeof value !== "string") return "/";

  const path = value.trim();
  if (!path || path.length > MAX_REDIRECT_LENGTH) return "/";
  if (!path.startsWith("/")) return "/";
  // Rutas de protocolo relativo: `//host` y `/\host`.
  if (path.startsWith("//") || path.startsWith("/\\")) return "/";
  // Evita salir del árbol de rutas con segmentos de navegación.
  if (path.split("/").some((segment) => segment === "..")) return "/";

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
    errors.title = "El título es obligatorio.";
  } else if (title.trim().length > ISSUE_MAX_TITLE) {
    errors.title = `El título no puede superar los ${ISSUE_MAX_TITLE} caracteres.`;
  }
  if (!description.trim()) {
    errors.description = "La descripción es obligatoria.";
  } else if (description.length > ISSUE_MAX_DESCRIPTION) {
    errors.description = `La descripción no puede superar los ${ISSUE_MAX_DESCRIPTION} caracteres.`;
  }
  return errors;
}

/** Longitudes de las columnas de perfil (espejo de `UserModel.MAX_LENGTHS`). */
const PROFILE_MAX_LENGTHS = Object.freeze({
  name: 100,
  surname: 100,
  email: 255,
  phone: 20,
});

/** Patrón de correo (espejo de `UserModel.EMAIL_PATTERN`). */
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/** Patrón de teléfono (espejo de `UserModel.PHONE_PATTERN`; la longitud va implícita). */
const PHONE_PATTERN = /^\+?[\d\s-]{7,20}$/;

/**
 * Valida la edición de datos personales con las mismas reglas y
 * mensajes que `UserModel.validateProfileUpdate` del backend
 * (`PATCH /auth/me`): nombre y apellidos obligatorios, correo con
 * formato válido y teléfono opcional (`null` o vacío lo limpian).
 *
 * @param {{name?: string, surname?: string, email?: string, phone?: string|null}} values
 *   Valores del formulario.
 * @returns {Record<string, string>} Errores por campo (vacío si es válido).
 */
export function validateProfileUpdate({ name, surname, email, phone } = {}) {
  const errors = {};

  if (typeof name !== "string" || name.trim().length === 0) {
    errors.name = "El nombre es obligatorio.";
  } else if (name.trim().length > PROFILE_MAX_LENGTHS.name) {
    errors.name = `El nombre no puede superar los ${PROFILE_MAX_LENGTHS.name} caracteres.`;
  }

  if (typeof surname !== "string" || surname.trim().length === 0) {
    errors.surname = "El apellidos es obligatorio.";
  } else if (surname.trim().length > PROFILE_MAX_LENGTHS.surname) {
    errors.surname = `El apellidos no puede superar los ${PROFILE_MAX_LENGTHS.surname} caracteres.`;
  }

  if (typeof email !== "string" || email.trim().length === 0) {
    errors.email = "El correo electrónico es obligatorio.";
  } else if (
    email.trim().length > PROFILE_MAX_LENGTHS.email ||
    !EMAIL_PATTERN.test(email.trim())
  ) {
    errors.email = "El correo electrónico no tiene un formato válido.";
  }

  // Teléfono opcional: `null` o cadena vacío lo limpian (el backend
  // los convierte en `NULL`), solo se valida si aporta contenido.
  if (phone !== null && phone !== undefined && phone !== "") {
    if (typeof phone !== "string" || !PHONE_PATTERN.test(phone.trim())) {
      errors.phone = "El teléfono no tiene un formato válido.";
    } else if (phone.trim().length > PROFILE_MAX_LENGTHS.phone) {
      errors.phone = `El teléfono no puede superar los ${PROFILE_MAX_LENGTHS.phone} caracteres.`;
    }
  }

  return errors;
}

/**
 * Convierte `HH:mm[:ss]` a minutos desde medianoche para comparar.
 *
 * @param {unknown} value - Candidato a hora.
 * @returns {number} Minutos, o `NaN` si no es una hora reconocible.
 */
export function timeToMinutes(value) {
  if (typeof value !== "string") return Number.NaN;
  const match = /^(\d{2}):(\d{2})(?::(\d{2}))?$/.exec(value.trim());
  if (!match) return Number.NaN;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  return hours * 60 + minutes;
}

/**
 * Valida el formulario de reserva con las mismas reglas que
 * `BookingModel.validateBookingCreate` del backend.
 *
 * Reglas cubiertas en cliente: fecha obligatoria y con formato
 * `YYYY-MM-DD`, sin fechas pasadas y con hasta 30 días de
 * antelación; horas `HH:mm[:ss]` con `end > start` y duración entre
 * 30 minutos y 4 horas. El solapamiento es asíncrono (depende de
 * la disponibilidad del servidor) y se comprueba con
 * `overlapsInterval` antes de enviar.
 *
 * @param {Object} [form] - Valores del formulario.
 * @param {string} [form.booking_date] - Fecha `YYYY-MM-DD`.
 * @param {string} [form.start_time] - Hora de inicio `HH:mm[:ss]`.
 * @param {string} [form.end_time] - Hora de finalización `HH:mm[:ss]`.
 * @returns {Object<string, string>} Errores por campo (vacío si es válido).
 */
export function validateBookingForm({
  booking_date,
  start_time,
  end_time,
} = {}) {
  const errors = {};

  if (!isCalendarDate(booking_date)) {
    errors.booking_date =
      "La fecha debe ser una fecha válida con formato YYYY-MM-DD.";
  } else {
    const today = todayIso();
    if (booking_date < today) {
      errors.booking_date = "No se pueden reservar fechas pasadas.";
    } else if (booking_date > addDaysIso(today, BOOKING_MAX_ADVANCE_DAYS)) {
      errors.booking_date = `Solo se aceptan reservas con hasta ${BOOKING_MAX_ADVANCE_DAYS} días de antelación.`;
    }
  }

  if (!isClockTime(start_time)) {
    errors.start_time =
      "La hora de inicio debe tener formato HH:mm o HH:mm:ss.";
  }

  if (!isClockTime(end_time)) {
    errors.end_time = "La hora de fin debe tener formato HH:mm o HH:mm:ss.";
  } else if (isClockTime(start_time)) {
    const duration = (toSeconds(end_time) - toSeconds(start_time)) / 60;
    if (duration <= 0) {
      errors.end_time = "La hora de fin debe ser posterior a la de inicio.";
    } else if (duration < BOOKING_MIN_DURATION_MINUTES) {
      errors.end_time = `La duración mínima es de ${BOOKING_MIN_DURATION_MINUTES} minutos.`;
    } else if (duration > BOOKING_MAX_DURATION_MINUTES) {
      errors.end_time = `La duración máxima es de ${BOOKING_MAX_DURATION_MINUTES} minutos (4 horas).`;
    }
  }

  return errors;
}

/** Longitud mínima de contraseña (espejo de `UserModel.isValidPassword`). */
const PASSWORD_MIN_LENGTH = 8;

/** Longitud máxima en bytes para que bcrypt no trunque (72). */
const PASSWORD_MAX_BYTES = 72;

/**
 * Valida el cambio de contraseña con las mismas reglas y mensajes
 * que el backend (`UserModel.validatePasswordChange` +
 * `authService.changePassword`): la actual obligatoria, la nueva con
 * ≥ 8 caracteres, letra y número (≤ 72 bytes) y distinta de la
 * actual. `confirm` es solo cliente: el contrato
 * `PasswordChangeRequest` tiene `additionalProperties: false` y no
 * admite ese campo en el cuerpo.
 *
 * @param {{current_password?: string, new_password?: string, confirm?: string}} values
 *   Valores del formulario.
 * @returns {Record<string, string>} Errores por campo (vacío si es válido).
 */
export function validatePasswordChange({
  current_password,
  new_password,
  confirm,
} = {}) {
  const errors = {};

  if (typeof current_password !== "string" || current_password.length === 0) {
    errors.current_password = "La contraseña actual es obligatoria.";
  }

  const policyOk =
    typeof new_password === "string" &&
    new_password.length >= PASSWORD_MIN_LENGTH &&
    new TextEncoder().encode(new_password).length <= PASSWORD_MAX_BYTES &&
    /[A-Za-z]/.test(new_password) &&
    /\d/.test(new_password);

  if (!policyOk) {
    errors.new_password =
      "La nueva contraseña debe tener al menos 8 caracteres e incluir una letra y un número.";
  } else if (new_password === current_password) {
    // Espejo del orden del servicio: primero la política, luego la
    // comprobación de distinta (el backend solo llega a ella si la
    // política pasa).
    errors.new_password =
      "La nueva contraseña no puede coincidir con la actual.";
  }

  if (confirm !== new_password) {
    errors.confirm = "Las contraseñas no coinciden.";
  }

  return errors;
}

/** Longitud máxima de vivienda (espejo de `CommunityModel.MAX_LENGTHS.housing`). */
const MEMBER_HOUSING_MAX_LENGTH = 50;

/**
 * Valida el alta de un miembro con las mismas reglas y mensajes que
 * `CommunityModel.validateMemberLink` (`POST /communities/:id/members`):
 * `id_user` obligatorio entero positivo y `housing` opcional de hasta
 * 50 caracteres (`null` o vacío lo limpian).
 *
 * @param {{id_user?: string|number, housing?: string|null}} values
 *   Valores del formulario (`id_user` llega como texto del input).
 * @returns {Record<string, string>} Errores por campo (vacío si es válido).
 */
export function validateMemberLink({ id_user, housing } = {}) {
  const errors = {};

  const numericId =
    typeof id_user === "string" ? Number(id_user.trim()) : id_user;
  if (!Number.isSafeInteger(numericId) || numericId < 1) {
    errors.id_user =
      "El identificador de usuario es obligatorio y debe ser un número positivo.";
  }

  if (housing !== undefined && housing !== null && housing !== "") {
    if (typeof housing !== "string") {
      errors.housing = "La vivienda debe ser texto o null.";
    } else if (housing.length > MEMBER_HOUSING_MAX_LENGTH) {
      errors.housing = `La vivienda no puede superar los ${MEMBER_HOUSING_MAX_LENGTH} caracteres.`;
    }
  }

  return errors;
}

/**
 * Comprueba si un intervalo solapa con alguna franja ocupada.
 *
 * Regla de solape clásica: `inicio < ocupadoFin && ocupadoInicio < fin`
 * (los extremos compartidos no se solapan, así que un turno que acaba
 * justo cuando empieza otro es válido).
 *
 * @param {string} start_time - Inicio propuesto `HH:mm[:ss]`.
 * @param {string} end_time - Fin propuesto `HH:mm[:ss]`.
 * @param {{start_time: string, end_time: string}[]} [occupied] - Franjas ocupadas.
 * @returns {boolean} `true` si hay solape con alguna ocupada.
 */
export function overlapsInterval(start_time, end_time, occupied = []) {
  const from = timeToMinutes(start_time);
  const to = timeToMinutes(end_time);
  if (Number.isNaN(from) || Number.isNaN(to)) return false;

  return occupied.some((item) => {
    const itemFrom = timeToMinutes(item?.start_time);
    const itemTo = timeToMinutes(item?.end_time);
    if (Number.isNaN(itemFrom) || Number.isNaN(itemTo)) return false;
    return from < itemTo && itemFrom < to;
  });
}

/**
 * Valida la edición de vivienda de un miembro con las mismas reglas
 * y mensajes que `CommunityModel.validateMemberUpdate`
 * (`PATCH /communities/:id/members/:userId`): solo se valida la
 * longitud del texto no vacío (el backend acepta `null`/vacío para
 * limpiar y coopera con `String()` en el servicio).
 *
 * @param {{housing?: string|null}} values - Valor del formulario.
 * @returns {Record<string, string>} Errores por campo (vacío si es válido).
 */
export function validateMemberUpdate({ housing } = {}) {
  const errors = {};
  if (
    typeof housing === "string" &&
    housing !== "" &&
    housing.length > MEMBER_HOUSING_MAX_LENGTH
  ) {
    errors.housing = `La vivienda no puede superar los ${MEMBER_HOUSING_MAX_LENGTH} caracteres.`;
  }
  return errors;
}

/** Longitud mínima de la contraseña. */
const REGISTER_PASSWORD_MIN_LENGTH = 8;
/** Tope en bytes de la contraseña. */
const REGISTER_PASSWORD_MAX_BYTES = 72;
/** Código de invitación alfanumérico 4–12. */
const INVITE_CODE_PATTERN = /^[A-Za-z0-9]{4,12}$/;
/**
 * Valida el formulario de registro en cliente con las mismas reglas
 * que `UserModel.validateRegister` del backend (`POST /auth/register`):
 * nombre y apellidos obligatorios ≤100, correo obligatorio ≤255 con
 * patrón, teléfono opcional con patrón, contraseña ≥8 con letra y
 * número (≤72 bytes), confirmación idéntica, código de invitación
 * **obligatorio** alfanumérico de 4 a 12 caracteres y términos
 * aceptados. La aceptación y la confirmación existen solo en cliente.
 *
 * @param {{name?: string, surname?: string, email?: string, phone?: string,
 *   password?: string, confirmPassword?: string, inviteCode?: string,
 *   terms?: boolean}} [values] - Valores crudos del formulario.
 * @returns {Record<string, string>} Errores por campo (vacío si es válido).
 */
export function validateRegisterForm({
  name,
  surname,
  email,
  phone,
  password,
  confirmPassword,
  inviteCode,
  terms,
} = {}) {
  const errors = {};
  if (typeof name !== "string" || name.trim().length === 0) {
    errors.name = "El nombre es obligatorio.";
  } else if (name.trim().length > PROFILE_MAX_LENGTHS.name) {
    errors.name = `El nombre no puede superar los ${PROFILE_MAX_LENGTHS.name} caracteres.`;
  }
  if (typeof surname !== "string" || surname.trim().length === 0) {
    errors.surname = "Los apellidos son obligatorios.";
  } else if (surname.trim().length > PROFILE_MAX_LENGTHS.surname) {
    errors.surname = `Los apellidos no pueden superar los ${PROFILE_MAX_LENGTHS.surname} caracteres.`;
  }
  if (typeof email !== "string" || email.trim().length === 0) {
    errors.email = "El correo electrónico es obligatorio.";
  } else if (
    email.trim().length > PROFILE_MAX_LENGTHS.email ||
    !EMAIL_PATTERN.test(email.trim())
  ) {
    errors.email = "El correo electrónico no tiene un formato válido.";
  }
  // Teléfono opcional: vacío lo omite; solo se valida si aporta contenido.
  if (phone !== null && phone !== undefined && phone !== "") {
    if (typeof phone !== "string" || !PHONE_PATTERN.test(phone.trim())) {
      errors.phone = "El teléfono no tiene un formato válido.";
    } else if (phone.trim().length > PROFILE_MAX_LENGTHS.phone) {
      errors.phone = `El teléfono no puede superar los ${PROFILE_MAX_LENGTHS.phone} caracteres.`;
    }
  }
  if (typeof password !== "string" || password.length === 0) {
    errors.password = "La contraseña es obligatoria.";
  } else if (
    password.length < REGISTER_PASSWORD_MIN_LENGTH ||
    !/[A-Za-z]/.test(password) ||
    !/\d/.test(password) ||
    new TextEncoder().encode(password).length > REGISTER_PASSWORD_MAX_BYTES
  ) {
    // Mismo mensaje que empuja el backend ante `isValidPassword` falso.
    errors.password =
      "La contraseña debe tener al menos 8 caracteres e incluir una letra y un número.";
  }
  if (typeof confirmPassword !== "string" || confirmPassword.length === 0) {
    errors.confirmPassword = "Confirma tu contraseña.";
  } else if (confirmPassword !== password) {
    errors.confirmPassword = "Las contraseñas no coinciden.";
  }
  if (typeof inviteCode !== "string" || inviteCode.trim() === "") {
    // Obligatorio (decisión de producto2026-12-15): una cuenta sin
    // comunidad no tiene sentido en la aplicación.
    errors.inviteCode = "El código de invitación es obligatorio.";
  } else if (!INVITE_CODE_PATTERN.test(inviteCode.trim())) {
    errors.inviteCode =
      "El código de invitación debe tener entre 4 y 12 caracteres alfanuméricos.";
  }
  if (terms !== true) {
    errors.terms =
      "Debes aceptar la Política de Privacidad y el Reglamento de Uso Digital.";
  }
  return errors;
}

export default {
  sanitizeInternalPath,
  validateIssueForm,
  validateMeetingForm,
  validateProfileUpdate,
  validatePasswordChange,
  validateMemberLink,
  validateMemberUpdate,
  overlapsInterval,
  timeToMinutes,
  validateBookingForm,
  validateRegisterForm,
};
