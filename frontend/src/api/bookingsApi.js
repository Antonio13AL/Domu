/**
 * Módulo de reservas de espacios comunes de la API de Domu (`/bookings`).
 */
import { del, get, patch, post } from './client.js';

/**
 * Lista reservas de una comunidad con paginación, orden y búsqueda.
 *
 * @param {number|string} communityId - Identificador de la comunidad.
 * @param {{page?: number, limit?: number, order?: 'asc'|'desc', sort?: 'booking_date'|'start_time'|'created_at'|'space_name'|'status', search?: string, status?: 'IN_PROGRESS'|'COMPLETED'|'CANCELLED', booking_date?: string, date_from?: string, date_to?: string, space_name?: string}} [params] Query params; el backend valida rangos (`page ≥ 1`, `limit 1–100`, `search ≤ 100`), el enum de estado y fechas en `YYYY-MM-DD`.
 * @param {{signal?: AbortSignal, timeout?: number}} [options] - Cancelación externa y timeout.
 * @returns {Promise<{bookings: object[], page: number, limit: number, total: number, total_pages: number}>} Listado paginado.
 * @throws {import('./client.js').ApiError} `VALIDATION_ERROR` (400), `UNAUTHORIZED` (401) o `FORBIDDEN` (403).
 */
export async function getBookings(communityId, params = {}, options = {}) {
  const { data } = await get(`/bookings/communities/${communityId}`, { ...options, params });
  return data;
}

/**
 * Turnos y franjas ocupadas de un espacio en una fecha
 *
 * @param {number|string} communityId - Identificador de la comunidad.
 * @param {{space_name: string, booking_date: string, exclude_booking_id?: number|string}} params `space_name` (≤ 100 caracteres) y `booking_date` (`YYYY-MM-DD`) son obligatorios; `exclude_booking_id` omite una reserva propia al editarla.
 * @param {{signal?: AbortSignal, timeout?: number}} [options] - Cancelación externa y timeout.
 * @returns {Promise<{availability: {space_name: string, booking_date: string, slot_minutes: number, slots: {slot: number, start_time: string, end_time: string, status: 'FREE'|'OCCUPIED'}[], occupied: {id_booking: number, start_time: string, end_time: string, status: string}[]}}>} Turnos del catálogo y franjas ocupadas.
 * @throws {import('./client.js').ApiError} `VALIDATION_ERROR` (400), `UNAUTHORIZED` (401) o `FORBIDDEN` (403).
 */
export async function getAvailability(communityId, params, options = {}) {
  const { data } = await get(`/bookings/availability/communities/${communityId}`, {
    ...options,
    params,
  });
  return data;
}

/**
 * Crea una reserva (estado inicial `IN_PROGRESS`, «En curso»).
 *
 * @param {number|string} communityId - Identificador de la comunidad.
 * @param {{space_name: string, booking_date: string, start_time: string, end_time: string, notes?: string|null}} body Cuerpo `BookingCreateRequest`: `space_name` ≤ 100; `booking_date` sin fechas pasadas y con ≤ 30 días de antelación; horas en `HH:mm` (o `HH:mm:ss`) con `end_time > start_time` y duración entre 30 minutos y 4 horas; `notes` opcional. `status` no se admite (anti mass-assignment).
 * @param {{signal?: AbortSignal, timeout?: number}} [options] - Cancelación externa y timeout.
 * @returns {Promise<{booking: object, quota?: {used: number, limit: number}}>} Reserva creada; `quota` solo si el espacio tiene cupo semanal.
 * @throws {import('./client.js').ApiError} `VALIDATION_ERROR` (400), `UNAUTHORIZED` (401), `FORBIDDEN` (403) o `CONFLICT` (409) si la franja está ocupada.
 */
export async function createBooking(communityId, body, options = {}) {
  const { data } = await post(`/bookings/communities/${communityId}`, body, options);
  return data;
}

/**
 * Detalle de una reserva (autor o `PRESIDENT`).
 *
 * @param {number|string} bookingId - Identificador de la reserva.
 * @param {{signal?: AbortSignal, timeout?: number}} [options] - Cancelación externa y timeout.
 * @returns {Promise<{booking: object}>} Reserva solicitada.
 * @throws {import('./client.js').ApiError} `UNAUTHORIZED` (401), `FORBIDDEN` (403) o `NOT_FOUND` (404).
 */
export async function getBooking(bookingId, options = {}) {
  const { data } = await get(`/bookings/${bookingId}`, options);
  return data;
}

/**
 * Edita una reserva mientras está `IN_PROGRESS` y no ha empezado
 *
 * @param {number|string} bookingId - Identificador de la reserva.
 * @param {{space_name?: string, booking_date?: string, start_time?: string, end_time?: string, notes?: string|null}} body Cuerpo `BookingUpdateRequest`: al menos un campo y ninguno desconocido; las horas pueden llegar en par.
 * @param {{signal?: AbortSignal, timeout?: number}} [options] - Cancelación externa y timeout.
 * @returns {Promise<{booking: object}>} Reserva actualizada.
 * @throws {import('./client.js').ApiError} `VALIDATION_ERROR` (400), `FORBIDDEN` (403), `NOT_FOUND` (404) o `CONFLICT` (409) si la franja está ocupada.
 */
export async function updateBooking(bookingId, body, options = {}) {
  const { data } = await patch(`/bookings/${bookingId}`, body, options);
  return data;
}

/**
 * Resuelve una reserva (solo `PRESIDENT` en la ruta).
 *
 * @param {number|string} bookingId - Identificador de la reserva.
 * @param {'CANCELLED'} status - Estado destino (único valor admitido).
 * @param {{signal?: AbortSignal, timeout?: number}} [options] - Cancelación externa y timeout.
 * @returns {Promise<{booking: object}>} Reserva en su nuevo estado.
 * @throws {import('./client.js').ApiError} `VALIDATION_ERROR` (400), `FORBIDDEN` (403), `NOT_FOUND` (404) o `CONFLICT` (409) si la transición no está permitida.
 */
export async function changeBookingStatus(bookingId, status, options = {}) {
  const { data } = await patch(`/bookings/${bookingId}/status`, { status }, options);
  return data;
}

/**
 * Cancela una reserva sin borrar la fila (autor o `PRESIDENT`).
 *
 * @param {number|string} bookingId - Identificador de la reserva.
 * @param {{signal?: AbortSignal, timeout?: number}} [options] - Cancelación externa y timeout.
 * @returns {Promise<{booking: object}>} Reserva cancelada (histórico).
 * @throws {import('./client.js').ApiError} `FORBIDDEN` (403), `NOT_FOUND` (404) o `CONFLICT` (409).
 */
export async function cancelBooking(bookingId, options = {}) {
  const { data } = await del(`/bookings/${bookingId}`, options);
  return data;
}
