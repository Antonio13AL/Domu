/**
 * Módulo de usuarios de la API de Domu (`/users`).
 *
 * Las cinco operaciones están reservadas a `PRESIDENT` en el
 * backend: cualquier error `FORBIDDEN` llega normalizado como `ApiError` y la
 * vista decide cómo mostrarlo.
 *
 * Todas las funciones devuelven el contenido de `data` (el cliente ya
 * entrega el sobre `{ status, data }`), y aceptan `options` para propagar
 * `AbortSignal` y timeout.
 *
 * Regla del proyecto: ninguna vista ni componente llama a `fetch`
 * directamente; toda petición pasa por `client.js`.
 */
import { get, patch, post } from './client.js';

/**
 * Lista usuarios con paginación, orden y búsqueda.
 *
 * @param {{page?: number, limit?: number, order?: 'asc'|'desc', sort?: 'name'|'surname'|'email'|'role'|'created_at', search?: string, role?: 'NEIGHBOR'|'PRESIDENT', is_active?: boolean, id_community?: number}} [params]
 *   Query params; el backend valida rangos (`page ≥ 1`, `limit 1–100`, `search ≤ 100`).
 * @param {{signal?: AbortSignal, timeout?: number}} [options] - Cancelación externa y timeout.
 * @returns {Promise<{users: object[], page: number, limit: number, total: number, total_pages: number}>} Listado paginado.
 * @throws {import('./client.js').ApiError} `VALIDATION_ERROR` (400), `UNAUTHORIZED` (401) o `FORBIDDEN` (403).
 */
export async function getUsers(params = {}, options = {}) {
  const { data } = await get('/users', { ...options, params });
  return data;
}

/**
 * Detalle de un usuario por su identificador.
 *
 * @param {number|string} userId - Identificador del usuario.
 * @param {{signal?: AbortSignal, timeout?: number}} [options] - Cancelación externa y timeout.
 * @returns {Promise<{user: object}>} Usuario solicitado.
 * @throws {import('./client.js').ApiError} `FORBIDDEN` (403) o `NOT_FOUND` (404).
 */
export async function getUser(userId, options = {}) {
  const { data } = await get(`/users/${userId}`, options);
  return data;
}

/**
 * Da de alta un usuario (vecino o presidente).
 *
 * @param {{name: string, surname: string, email: string, password: string, phone?: string|null, role?: 'NEIGHBOR'|'PRESIDENT', id_community?: number|null, housing?: string|null}} body
 *   Cuerpo `UserCreateRequest` (`additionalProperties: false`).
 * @param {{signal?: AbortSignal, timeout?: number}} [options] - Cancelación externa y timeout.
 * @returns {Promise<{user: object}>} Usuario creado.
 * @throws {import('./client.js').ApiError} `VALIDATION_ERROR` (400), `FORBIDDEN` (403) o `CONFLICT` (409).
 */
export async function createUser(body, options = {}) {
  const { data } = await post('/users', body, options);
  return data;
}

/**
 * Actualiza los datos de un usuario.
 *
 * @param {number|string} userId - Identificador del usuario.
 * @param {{name?: string, surname?: string, email?: string, phone?: string|null, role?: 'NEIGHBOR'|'PRESIDENT', id_community?: number|null, housing?: string|null}} body
 *   Cuerpo `UserUpdateRequest`: al menos una clave y ninguna desconocida.
 * @param {{signal?: AbortSignal, timeout?: number}} [options] - Cancelación externa y timeout.
 * @returns {Promise<{user: object}>} Usuario actualizado.
 * @throws {import('./client.js').ApiError} `VALIDATION_ERROR` (400), `FORBIDDEN` (403) o `NOT_FOUND` (404).
 */
export async function updateUser(userId, body, options = {}) {
  const { data } = await patch(`/users/${userId}`, body, options);
  return data;
}

/**
 * Activa o desactiva un usuario.
 *
 * @param {number|string} userId - Identificador del usuario.
 * @param {boolean} isActive - `true` para activar, `false` para desactivar.
 * @param {{signal?: AbortSignal, timeout?: number}} [options] - Cancelación externa y timeout.
 * @returns {Promise<{user: object}>} Usuario con el nuevo estado.
 * @throws {import('./client.js').ApiError} `VALIDATION_ERROR` (400), `FORBIDDEN` (403), `NOT_FOUND` (404).
 */
export async function updateStatus(userId, isActive, options = {}) {
  const { data } = await patch(`/users/${userId}/status`, { is_active: isActive }, options);
  return data;
}
