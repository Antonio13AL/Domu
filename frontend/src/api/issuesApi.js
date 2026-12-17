/**
 * Módulo de incidencias de la API de Domu (`/issues`).
 */
import { del, get, patch, post } from './client.js';

/**
 * Lista incidencias de una comunidad con paginación, orden y búsqueda.
 *
 * @param {number|string} communityId - Identificador de la comunidad.
 * @param {{page?: number, limit?: number, order?: 'asc'|'desc', sort?: 'created_at'|'updated_at'|'title'|'priority'|'status', search?: string, status?: 'PENDING'|'IN_PROGRESS'|'RESOLVED'|'REJECTED', priority?: 'LOW'|'MEDIUM'|'HIGH'|'URGENT', category?: 'PLUMBING'|'ELECTRICAL'|'ELEVATOR'|'CLEANING'|'SECURITY'|'OTHER'}} [params] Query params; el backend valida rangos (`page ≥ 1`, `limit 1–100`, `search ≤ 100`) y enums.
 * @param {{signal?: AbortSignal, timeout?: number}} [options] - Cancelación externa y timeout.
 * @returns {Promise<{issues: object[], page: number, limit: number, total: number, total_pages: number}>} Listado paginado.
 * @throws {import('./client.js').ApiError} `VALIDATION_ERROR` (400), `UNAUTHORIZED` (401), `FORBIDDEN` (403) o `NOT_FOUND` (404).
 */
export async function getIssues(communityId, params = {}, options = {}) {
  const { data } = await get(`/issues/communities/${communityId}`, { ...options, params });
  return data;
}

/**
 * Crea una incidencia en la comunidad (estado inicial `PENDING`).
 *
 * @param {number|string} communityId - Identificador de la comunidad.
 * @param {{title: string, description: string, category?: 'PLUMBING'|'ELECTRICAL'|'ELEVATOR'|'CLEANING'|'SECURITY'|'OTHER'|null, priority?: 'LOW'|'MEDIUM'|'HIGH'|'URGENT', location?: string|null, assigned_technician?: string|null}} body Cuerpo `IssueCreateRequest`: `title` ≤ 200 y `description` ≤ 5000 son obligatorios; `category` es anulable, `priority` por defecto `MEDIUM` y `location`/`assigned_technician` son anulables (≤ 100).
 * @param {{signal?: AbortSignal, timeout?: number}} [options] - Cancelación externa y timeout.
 * @returns {Promise<{issue: object}>} Incidencia creada.
 * @throws {import('./client.js').ApiError} `VALIDATION_ERROR` (400), `UNAUTHORIZED` (401) o `FORBIDDEN` (403).
 */
export async function createIssue(communityId, body, options = {}) {
  const { data } = await post(`/issues/communities/${communityId}`, body, options);
  return data;
}

/**
 * Detalle de una incidencia por su identificador.
 *
 * @param {number|string} issueId - Identificador de la incidencia.
 * @param {{signal?: AbortSignal, timeout?: number}} [options] - Cancelación externa y timeout.
 * @returns {Promise<{issue: object}>} Incidencia solicitada.
 * @throws {import('./client.js').ApiError} `UNAUTHORIZED` (401), `FORBIDDEN` (403) o `NOT_FOUND` (404).
 */
export async function getIssue(issueId, options = {}) {
  const { data } = await get(`/issues/${issueId}`, options);
  return data;
}

/**
 * Edita campos de una incidencia; `status` no es editable por aquí.
 *
 * @param {number|string} issueId - Identificador de la incidencia.
 * @param {{title?: string, description?: string, category?: 'PLUMBING'|'ELECTRICAL'|'ELEVATOR'|'CLEANING'|'SECURITY'|'OTHER'|null, priority?: 'LOW'|'MEDIUM'|'HIGH'|'URGENT', location?: string|null, assigned_technician?: string|null}} body Cuerpo `IssueUpdateRequest`: al menos un campo y ninguno desconocido (`location` y `assigned_technician` anulables, ≤ 100).
 * @param {{signal?: AbortSignal, timeout?: number}} [options] - Cancelación externa y timeout.
 * @returns {Promise<{issue: object}>} Incidencia actualizada.
 * @throws {import('./client.js').ApiError} `VALIDATION_ERROR` (400), `FORBIDDEN` (403) o `NOT_FOUND` (404).
 */
export async function updateIssue(issueId, body, options = {}) {
  const { data } = await patch(`/issues/${issueId}`, body, options);
  return data;
}

/**
 * Cambia el estado de una incidencia (solo `PRESIDENT`).
 *
 * @param {number|string} issueId - Identificador de la incidencia.
 * @param {'PENDING'|'IN_PROGRESS'|'RESOLVED'|'REJECTED'} status - Estado destino.
 * @param {{signal?: AbortSignal, timeout?: number}} [options] - Cancelación externa y timeout.
 * @returns {Promise<{issue: object}>} Incidencia en su nuevo estado.
 * @throws {import('./client.js').ApiError} `VALIDATION_ERROR` (400), `FORBIDDEN` (403), `NOT_FOUND` (404) o `CONFLICT` (409) si la transición no está permitida.
 */
export async function changeIssueStatus(issueId, status, options = {}) {
  const { data } = await patch(`/issues/${issueId}/status`, { status }, options);
  return data;
}

/**
 * Elimina una incidencia (solo `PRESIDENT`).
 *
 * @param {number|string} issueId - Identificador de la incidencia.
 * @param {{signal?: AbortSignal, timeout?: number}} [options] - Cancelación externa y timeout.
 * @returns {Promise<{deleted: boolean}>} Confirmación del borrado.
 * @throws {import('./client.js').ApiError} `UNAUTHORIZED` (401), `FORBIDDEN` (403) o `NOT_FOUND` (404).
 */
export async function deleteIssue(issueId, options = {}) {
  const { data } = await del(`/issues/${issueId}`, options);
  return data;
}
/**
 * Historial de actualizaciones de una incidencia (solo inserción).
 *
 * @param {number|string} issueId - Identificador de la incidencia.
 * @param {{signal?: AbortSignal, timeout?: number}} [options] - Cancelación externa y timeout.
 * @returns {Promise<{updates: object[]}>} Actualizaciones en orden cronológico (`comment`, autor y `created_at`).
 * @throws {import('./client.js').ApiError} `UNAUTHORIZED` (401), `FORBIDDEN` (403) o `NOT_FOUND` (404).
 */
export async function listIssueUpdates(issueId, options = {}) {
  const { data } = await get(`/issues/${issueId}/updates`, options);
  return data;
}
/**
 * Añade una actualización al historial (autor de la incidencia o `PRESIDENT`).
 *
 * @param {number|string} issueId - Identificador de la incidencia.
 * @param {{comment: string}} body - Cuerpo `IssueUpdateCreateRequest`: `comment` obligatorio.
 * @param {{signal?: AbortSignal, timeout?: number}} [options] - Cancelación externa y timeout.
 * @returns {Promise<{update: object}>} Actualización creada.
 * @throws {import('./client.js').ApiError} `VALIDATION_ERROR` (400), `UNAUTHORIZED` (401), `FORBIDDEN` (403) o `NOT_FOUND` (404).
 */
export async function createIssueUpdate(issueId, body, options = {}) {
  const { data } = await post(`/issues/${issueId}/updates`, body, options);
  return data;
}
/**
 * Asigna (o quita con `null`) el técnico de una incidencia (solo `PRESIDENT`).
 *
 * @param {number|string} issueId - Identificador de la incidencia.
 * @param {string|null} assignedTechnician - Texto del técnico; `null` lo quita.
 * @param {{signal?: AbortSignal, timeout?: number}} [options] - Cancelación externa y timeout.
 * @returns {Promise<{issue: object}>} Incidencia con el técnico actualizado.
 * @throws {import('./client.js').ApiError} `VALIDATION_ERROR` (400), `UNAUTHORIZED` (401), `FORBIDDEN` (403) o `NOT_FOUND` (404).
 */
export async function assignIssueTechnician(issueId, assignedTechnician, options = {}) {
  const { data } = await patch(`/issues/${issueId}/assign`, { assigned_technician: assignedTechnician }, options);
  return data;
}
