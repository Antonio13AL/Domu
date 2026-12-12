/**
 * Módulo de espacios comunes (`/spaces`).
 *
 * Catálogo por comunidad (capacidad, equipamiento, horario, turnos,
 * tarifa, fianza y cupo semanal) que consumen las vistas de reservas
 * para pintar disponibilidad y validar `space_name`. El backend
 * decide los permisos: cualquier miembro activo lee; solo
 * `PRESIDENT` crea, edita o elimina.
 *
 * Todas las funciones devuelven el contenido de `data` (el cliente ya
 * entrega el sobre `{ status, data }`), y aceptan `options` para
 * propagar `AbortSignal` y timeout.
 */
import { del, get, patch, post } from './client.js';

/**
 * Lista el catálogo de espacios de una comunidad con paginación,
 * orden y búsqueda.
 *
 * @param {number|string} communityId - Identificador de la comunidad.
 * @param {{page?: number, limit?: number, order?: 'asc'|'desc', sort?: 'name'|'price'|'created_at', search?: string}} [params]
 *   Query params; el backend valida rangos (`page ≥ 1`, `limit 1–100`, `search ≤ 100`) y la lista blanca de `sort`.
 * @param {{signal?: AbortSignal, timeout?: number}} [options] - Cancelación externa y timeout.
 * @returns {Promise<{spaces: object[], page: number, limit: number, total: number, total_pages: number}>} Catálogo paginado.
 * @throws {import('./client.js').ApiError} `VALIDATION_ERROR` (400), `UNAUTHORIZED` (401) o `FORBIDDEN` (403).
 */
export async function getSpaces(communityId, params = {}, options = {}) {
  const { data } = await get(`/spaces/${communityId}`, { ...options, params });
  return data;
}

/**
 * Crea un espacio del catálogo (solo `PRESIDENT`).
 *
 * @param {number|string} communityId - Identificador de la comunidad.
 * @param {{name: string, capacity: number, equipment?: string|null, open_time?: string|null, close_time?: string|null, slot_minutes?: number, price?: number, deposit?: number, weekly_quota?: number|null}} body
 *   Cuerpo `SpaceCreateRequest`: `name` y `capacity` obligatorios;
 *   `open_time` y `close_time` deben llegar juntos (o ninguno);
 *   `slot_minutes` por defecto 60; `weekly_quota` activa cupo semanal.
 * @param {{signal?: AbortSignal, timeout?: number}} [options] - Cancelación externa y timeout.
 * @returns {Promise<{space: object}>} Espacio creado.
 * @throws {import('./client.js').ApiError} `VALIDATION_ERROR` (400), `UNAUTHORIZED` (401), `FORBIDDEN` (403) o `CONFLICT` (409) si el nombre ya existe en la comunidad.
 */
export async function createSpace(communityId, body, options = {}) {
  const { data } = await post(`/spaces/${communityId}`, body, options);
  return data;
}

/**
 * Detalle de un espacio del catálogo.
 *
 * @param {number|string} communityId - Identificador de la comunidad.
 * @param {number|string} spaceId - Identificador del espacio.
 * @param {{signal?: AbortSignal, timeout?: number}} [options] - Cancelación externa y timeout.
 * @returns {Promise<{space: object}>} Espacio solicitado.
 * @throws {import('./client.js').ApiError} `UNAUTHORIZED` (401), `FORBIDDEN` (403) o `NOT_FOUND` (404).
 */
export async function getSpace(communityId, spaceId, options = {}) {
  const { data } = await get(`/spaces/${communityId}/${spaceId}`, options);
  return data;
}

/**
 * Edita un espacio del catálogo (solo `PRESIDENT`).
 *
 * @param {number|string} communityId - Identificador de la comunidad.
 * @param {number|string} spaceId - Identificador del espacio.
 * @param {{name?: string, capacity?: number, equipment?: string|null, open_time?: string|null, close_time?: string|null, slot_minutes?: number, price?: number, deposit?: number, weekly_quota?: number|null}} body
 *   Cuerpo `SpaceUpdateRequest`: al menos un campo y ninguno
 *   desconocido; `open_time` y `close_time` deben ir juntos.
 * @param {{signal?: AbortSignal, timeout?: number}} [options] - Cancelación externa y timeout.
 * @returns {Promise<{space: object}>} Espacio actualizado.
 * @throws {import('./client.js').ApiError} `VALIDATION_ERROR` (400), `UNAUTHORIZED` (401), `FORBIDDEN` (403), `NOT_FOUND` (404) o `CONFLICT` (409) si el nombre ya existe.
 */
export async function updateSpace(communityId, spaceId, body, options = {}) {
  const { data } = await patch(`/spaces/${communityId}/${spaceId}`, body, options);
  return data;
}

/**
 * Elimina un espacio del catálogo (solo `PRESIDENT`; borrado físico:
 * las reservas referencian el espacio por nombre, sin FK).
 *
 * @param {number|string} communityId - Identificador de la comunidad.
 * @param {number|string} spaceId - Identificador del espacio.
 * @param {{signal?: AbortSignal, timeout?: number}} [options] - Cancelación externa y timeout.
 * @returns {Promise<{deleted: boolean}>} Confirmación del borrado.
 * @throws {import('./client.js').ApiError} `UNAUTHORIZED` (401), `FORBIDDEN` (403) o `NOT_FOUND` (404).
 */
export async function deleteSpace(communityId, spaceId, options = {}) {
  const { data } = await del(`/spaces/${communityId}/${spaceId}`, options);
  return data;
}
