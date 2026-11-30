/**
 * Módulo de comunidades y miembros de la API de Domu (`/communities`).
 *
 * Listado/lectura, alta y edición de la comunidad,
 * archivado, rotación del código de invitación y gestión de miembros.
 *
 * El backend decide los permisos (`PRESIDENT` para las operaciones de
 * escritura; el `NEIGHBOR` solo ve la suya), por lo que los errores
 * `FORBIDDEN` llegan normalizados como `ApiError`.
 *
 * Todas las funciones devuelven el contenido de `data` (el cliente ya
 * entrega el sobre `{ status, data }`), y aceptan `options` para propagar
 * `AbortSignal` y timeout.
 *
 * Regla del proyecto: ninguna vista ni componente llama a `fetch`
 * directamente; toda petición pasa por `client.js`.
 */
import { del, get, patch, post } from './client.js';

/**
 * Lista comunidades con paginación, orden y búsqueda.
 *
 * @param {{page?: number, limit?: number, order?: 'asc'|'desc', sort?: 'name'|'city'|'created_at', search?: string, is_active?: boolean}} [params]
 *   Query params; `PRESIDENT` ve todas y `NEIGHBOR` solo la suya.
 * @param {{signal?: AbortSignal, timeout?: number}} [options] - Cancelación externa y timeout.
 * @returns {Promise<{communities: object[], page: number, limit: number, total: number, total_pages: number}>} Listado paginado.
 * @throws {import('./client.js').ApiError} `VALIDATION_ERROR` (400) o `UNAUTHORIZED` (401).
 */
export async function getCommunities(params = {}, options = {}) {
  const { data } = await get('/communities', { ...options, params });
  return data;
}

/**
 * Detalle de una comunidad por su identificador.
 *
 * @param {number|string} communityId - Identificador de la comunidad.
 * @param {{signal?: AbortSignal, timeout?: number}} [options] - Cancelación externa y timeout.
 * @returns {Promise<{community: object}>} Comunidad solicitada.
 * @throws {import('./client.js').ApiError} `FORBIDDEN` (403) o `NOT_FOUND` (404).
 */
export async function getCommunity(communityId, options = {}) {
  const { data } = await get(`/communities/${communityId}`, options);
  return data;
}

/**
 * Crea una comunidad; si no llega `invite_code`, el backend genera uno único.
 *
 * @param {{name: string, address: string, city: string, postal_code: string, invite_code?: string}} body
 *   Cuerpo `CommunityCreateRequest` (`additionalProperties: false`).
 * @param {{signal?: AbortSignal, timeout?: number}} [options] - Cancelación externa y timeout.
 * @returns {Promise<{community: object}>} Comunidad creada.
 * @throws {import('./client.js').ApiError} `VALIDATION_ERROR` (400), `FORBIDDEN` (403) o `CONFLICT` (409).
 */
export async function createCommunity(body, options = {}) {
  const { data } = await post('/communities', body, options);
  return data;
}

/**
 * Actualiza los datos de una comunidad.
 *
 * @param {number|string} communityId - Identificador de la comunidad.
 * @param {{name?: string, address?: string, city?: string, postal_code?: string}} body
 *   Cuerpo `CommunityUpdateRequest`: al menos una clave y ninguna desconocida.
 * @param {{signal?: AbortSignal, timeout?: number}} [options] - Cancelación externa y timeout.
 * @returns {Promise<{community: object}>} Comunidad actualizada.
 * @throws {import('./client.js').ApiError} `VALIDATION_ERROR` (400), `FORBIDDEN` (403) o `NOT_FOUND` (404).
 */
export async function updateCommunity(communityId, body, options = {}) {
  const { data } = await patch(`/communities/${communityId}`, body, options);
  return data;
}

/**
 * Archiva o reactiva una comunidad.
 *
 * @param {number|string} communityId - Identificador de la comunidad.
 * @param {boolean} isActive - `true` para reactivar, `false` para archivar.
 * @param {{signal?: AbortSignal, timeout?: number}} [options] - Cancelación externa y timeout.
 * @returns {Promise<{community: object}>} Comunidad con el nuevo estado.
 * @throws {import('./client.js').ApiError} `VALIDATION_ERROR` (400), `FORBIDDEN` (403) o `NOT_FOUND` (404).
 */
export async function updateStatus(communityId, isActive, options = {}) {
  const { data } = await patch(`/communities/${communityId}/status`, { is_active: isActive }, options);
  return data;
}

/**
 * Rota el código de invitación: invalida el anterior.
 *
 * @param {number|string} communityId - Identificador de la comunidad.
 * @param {{signal?: AbortSignal, timeout?: number}} [options] - Cancelación externa y timeout.
 * @returns {Promise<{community: object}>} Comunidad con el `invite_code` nuevo.
 * @throws {import('./client.js').ApiError} `FORBIDDEN` (403), `NOT_FOUND` (404) o `CONFLICT` (409).
 */
export async function rotateInviteCode(communityId, options = {}) {
  const { data } = await post(`/communities/${communityId}/invite-code`, undefined, options);
  return data;
}

/**
 * Lista los miembros de una comunidad con paginación.
 *
 * @param {number|string} communityId - Identificador de la comunidad.
 * @param {{page?: number, limit?: number, order?: 'asc'|'desc', sort?: 'name'|'surname'|'role'|'created_at', search?: string}} [params]
 *   Query params del listado de miembros.
 * @param {{signal?: AbortSignal, timeout?: number}} [options] - Cancelación externa y timeout.
 * @returns {Promise<{members: object[], page: number, limit: number, total: number, total_pages: number}>} Miembros paginados.
 * @throws {import('./client.js').ApiError} `VALIDATION_ERROR` (400), `FORBIDDEN` (403) o `NOT_FOUND` (404).
 */
export async function getMembers(communityId, params = {}, options = {}) {
  const { data } = await get(`/communities/${communityId}/members`, { ...options, params });
  return data;
}

/**
 * Vincula un usuario existente a la comunidad.
 *
 * @param {number|string} communityId - Identificador de la comunidad.
 * @param {{id_user: number, housing?: string|null}} body - Cuerpo `MemberLinkRequest`.
 * @param {{signal?: AbortSignal, timeout?: number}} [options] - Cancelación externa y timeout.
 * @returns {Promise<{member: object}>} Miembro recién vinculado.
 * @throws {import('./client.js').ApiError} `VALIDATION_ERROR` (400), `FORBIDDEN` (403), `NOT_FOUND` (404) o `CONFLICT` (409).
 */
export async function addMember(communityId, body, options = {}) {
  const { data } = await post(`/communities/${communityId}/members`, body, options);
  return data;
}

/**
 * Edita la vivienda de un miembro de la comunidad.
 *
 * @param {number|string} communityId - Identificador de la comunidad.
 * @param {number|string} userId - Identificador del miembro.
 * @param {string|null} housing - Vivienda; `null` o cadena vacía la vacían.
 * @param {{signal?: AbortSignal, timeout?: number}} [options] - Cancelación externa y timeout.
 * @returns {Promise<{member: object}>} Miembro actualizado.
 * @throws {import('./client.js').ApiError} `VALIDATION_ERROR` (400), `FORBIDDEN` (403) o `NOT_FOUND` (404).
 */
export async function updateMember(communityId, userId, housing, options = {}) {
  const { data } = await patch(`/communities/${communityId}/members/${userId}`, { housing }, options);
  return data;
}

/**
 * Desvincula a un miembro de la comunidad.
 *
 * @param {number|string} communityId - Identificador de la comunidad.
 * @param {number|string} userId - Identificador del miembro.
 * @param {{signal?: AbortSignal, timeout?: number}} [options] - Cancelación externa y timeout.
 * @returns {Promise<{member: object}>} Miembro desvinculado.
 * @throws {import('./client.js').ApiError} `FORBIDDEN` (403) o `NOT_FOUND` (404).
 */
export async function removeMember(communityId, userId, options = {}) {
  const { data } = await del(`/communities/${communityId}/members/${userId}`, options);
  return data;
}
