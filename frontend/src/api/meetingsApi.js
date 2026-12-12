/**
 * Módulo de reuniones y asistencia de la API de Domu (`/meetings`).
 *
 * Listado paginado por comunidad con filtro de estado, detalle y acta,
 * alta, edición, cambio de estado, listado de asistencia y confirmación
 * de asistencia. El backend decide los permisos: las operaciones de
 * gestión son de `PRESIDENT` y la confirmación de asistencia del
 * `NEIGHBOR`, por lo que los errores `FORBIDDEN` llegan normalizados
 * como `ApiError`.
 *
 * Todas las funciones devuelven el contenido de `data` (el cliente ya
 * entrega el sobre `{ status, data }`), y aceptan `options` para propagar
 * `AbortSignal` y timeout.
 *
 * Regla del proyecto: ninguna vista ni componente llama a `fetch`
 * directamente; toda petición pasa por `client.js`.
 */
import { get, patch, post, put } from './client.js';

/**
 * Lista reuniones de una comunidad con paginación, orden, búsqueda y
 * filtro de estado.
 *
 * @param {number|string} communityId - Identificador de la comunidad.
 * @param {{page?: number, limit?: number, order?: 'asc'|'desc', sort?: 'date'|'created_at'|'title'|'state', search?: string, state?: 'SCHEDULED'|'IN_PROGRESS'|'CLOSED'|'CANCELLED'}} [params]
 *   Query params; el backend valida rangos (`page ≥ 1`, `limit 1–100`, `search ≤ 100`) y el enum de estado.
 * @param {{signal?: AbortSignal, timeout?: number}} [options] - Cancelación externa y timeout.
 * @returns {Promise<{meetings: object[], page: number, limit: number, total: number, total_pages: number}>} Listado paginado.
 * @throws {import('./client.js').ApiError} `VALIDATION_ERROR` (400), `UNAUTHORIZED` (401), `FORBIDDEN` (403) o `NOT_FOUND` (404).
 */
export async function getMeetings(communityId, params = {}, options = {}) {
  const { data } = await get(`/meetings/communities/${communityId}`, { ...options, params });
  return data;
}

/**
 * Crea una reunión (solo `PRESIDENT`; estado inicial `SCHEDULED`).
 *
 * @param {number|string} communityId - Identificador de la comunidad.
 * @param {{date: string, start_time: string, end_time: string, title: string, agenda?: string|null, type?: 'ORDINARY'|'EXTRAORDINARY'}} body
 *   Cuerpo `MeetingCreateRequest`: `date` en `YYYY-MM-DD`, horas en
 *   `HH:mm` (o `HH:mm:ss`) con `end_time > start_time`, `title`
 *   obligatorio, `agenda` opcional (el acta se redacta después) y
 *   `type` opcional (convocatoria ordinaria por defecto).
 * @param {{signal?: AbortSignal, timeout?: number}} [options] - Cancelación externa y timeout.
 * @returns {Promise<{meeting: object}>} Reunión creada.
 * @throws {import('./client.js').ApiError} `VALIDATION_ERROR` (400), `UNAUTHORIZED` (401) o `FORBIDDEN` (403).
 */
export async function createMeeting(communityId, body, options = {}) {
  const { data } = await post(`/meetings/communities/${communityId}`, body, options);
  return data;
}

/**
 * Detalle de una reunión, incluido el acta (`minutes`).
 *
 * @param {number|string} meetingId - Identificador de la reunión.
 * @param {{signal?: AbortSignal, timeout?: number}} [options] - Cancelación externa y timeout.
 * @returns {Promise<{meeting: object}>} Reunión solicitada.
 * @throws {import('./client.js').ApiError} `UNAUTHORIZED` (401), `FORBIDDEN` (403) o `NOT_FOUND` (404).
 */
export async function getMeeting(meetingId, options = {}) {
  const { data } = await get(`/meetings/${meetingId}`, options);
  return data;
}

/**
 * Edita una reunión (solo `PRESIDENT`).
 *
 * @param {number|string} meetingId - Identificador de la reunión.
 * @param {{date?: string, start_time?: string, end_time?: string, title?: string, agenda?: string|null, type?: 'ORDINARY'|'EXTRAORDINARY', minutes?: string|null}} body
 *   Cuerpo `MeetingUpdateRequest`: al menos un campo y ninguno
 *   desconocido; `minutes` es el acta y solo se admite con la reunión
 *   `CLOSED`; `type` cambia el tipo de convocatoria.
 * @param {{signal?: AbortSignal, timeout?: number}} [options] - Cancelación externa y timeout.
 * @returns {Promise<{meeting: object}>} Reunión actualizada.
 * @throws {import('./client.js').ApiError} `VALIDATION_ERROR` (400), `FORBIDDEN` (403) o `NOT_FOUND` (404).
 */
export async function updateMeeting(meetingId, body, options = {}) {
  const { data } = await patch(`/meetings/${meetingId}`, body, options);
  return data;
}

/**
 * Cambia el estado de una reunión (solo `PRESIDENT`).
 *
 * Transiciones admitidas: `SCHEDULED → IN_PROGRESS | CANCELLED` e
 * `IN_PROGRESS → CLOSED | CANCELLED`; `CLOSED` y `CANCELLED` son finales.
 *
 * @param {number|string} meetingId - Identificador de la reunión.
 * @param {'SCHEDULED'|'IN_PROGRESS'|'CLOSED'|'CANCELLED'} state - Estado destino.
 * @param {{signal?: AbortSignal, timeout?: number}} [options] - Cancelación externa y timeout.
 * @returns {Promise<{meeting: object}>} Reunión en su nuevo estado.
 * @throws {import('./client.js').ApiError} `VALIDATION_ERROR` (400), `FORBIDDEN` (403), `NOT_FOUND` (404) o `CONFLICT` (409) si la transición no está permitida.
 */
export async function changeMeetingStatus(meetingId, state, options = {}) {
  const { data } = await patch(`/meetings/${meetingId}/status`, { state }, options);
  return data;
}

/**
 * Lista la asistencia de una reunión (solo `PRESIDENT`).
 *
 * @param {number|string} meetingId - Identificador de la reunión.
 * @param {{signal?: AbortSignal, timeout?: number}} [options] - Cancelación externa y timeout.
 * @returns {Promise<{attendees: object[]}>} Miembros con su `attendance_status`.
 * @throws {import('./client.js').ApiError} `UNAUTHORIZED` (401), `FORBIDDEN` (403) o `NOT_FOUND` (404).
 */
export async function getAttendance(meetingId, options = {}) {
  const { data } = await get(`/meetings/${meetingId}/attendance`, options);
  return data;
}

/**
 * Confirma la asistencia del usuario autenticado (solo `NEIGHBOR`).
 * Asistencia binaria: `ATTENDING` ("Asistirá") o `NOT_ATTENDING`
 * ("No asistirá"); `PENDING` es el estado por defecto y no se envía.
 * Responde `409` si la reunión está `CANCELLED`.
 *
 * @param {number|string} meetingId - Identificador de la reunión.
 * @param {'ATTENDING'|'NOT_ATTENDING'} attendanceStatus - Confirmación.
 * @param {{signal?: AbortSignal, timeout?: number}} [options] - Cancelación externa y timeout.
 * @returns {Promise<{attendance: object}>} Asistencia confirmada.
 * @throws {import('./client.js').ApiError} `VALIDATION_ERROR` (400), `FORBIDDEN` (403) o `NOT_FOUND` (404).
 */
export async function confirmAttendance(meetingId, attendanceStatus, options = {}) {
  const { data } = await put(
    `/meetings/${meetingId}/attendance`,
    { attendance_status: attendanceStatus },
    options,
  );
  return data;
}
