/**
 * Módulo de votaciones de la API de Domu (`/votes`).
 *
 * El listado y la creación son un subrecurso de la reunión; el resto
 * operan sobre la votación: detalle, edición, apertura/cierre, emisión
 * del voto y resultados. El backend decide los permisos: la gestión es
 * de `PRESIDENT` y el voto del `NEIGHBOR`, por lo que los errores
 * `FORBIDDEN` llegan normalizados como `ApiError`.
 *
 * Todas las funciones devuelven el contenido de `data` (el cliente ya
 * entrega el sobre `{ status, data }`), y aceptan `options` para propagar
 * `AbortSignal` y timeout.
 */
import { get, patch, post } from './client.js';

/**
 * Lista las votaciones de una reunión con paginación y orden.
 *
 * @param {number|string} meetingId - Identificador de la reunión.
 * @param {{page?: number, limit?: number, order?: 'asc'|'desc', sort?: 'created_at'|'title'|'status'}} [params]
 *   Query params; el backend valida rangos (`page ≥ 1`, `limit 1–100`) y la lista blanca de orden.
 * @param {{signal?: AbortSignal, timeout?: number}} [options] - Cancelación externa y timeout.
 * @returns {Promise<{votes: object[], page: number, limit: number, total: number, total_pages: number}>} Listado paginado.
 * @throws {import('./client.js').ApiError} `VALIDATION_ERROR` (400), `UNAUTHORIZED` (401), `FORBIDDEN` (403) o `NOT_FOUND` (404).
 */
export async function getVotes(meetingId, params = {}, options = {}) {
  const { data } = await get(`/votes/meetings/${meetingId}`, { ...options, params });
  return data;
}

/**
 * Crea una votación en una reunión (solo `PRESIDENT`; estado inicial `DRAFT`).
 *
 * @param {number|string} meetingId - Identificador de la reunión.
 * @param {{title: string, description?: string|null, opens_at?: string|null, closes_at?: string|null}} body
 *   Cuerpo `VoteCreateRequest`: `title` obligatorio; `opens_at` y
 *   `closes_at` deben indicarse juntos en `YYYY-MM-DD HH:mm:ss` y con
 *   `opens_at < closes_at`.
 * @param {{signal?: AbortSignal, timeout?: number}} [options] - Cancelación externa y timeout.
 * @returns {Promise<{vote: object}>} Votación creada.
 * @throws {import('./client.js').ApiError} `VALIDATION_ERROR` (400), `UNAUTHORIZED` (401), `FORBIDDEN` (403) o `CONFLICT` (409).
 */
export async function createVote(meetingId, body, options = {}) {
  const { data } = await post(`/votes/meetings/${meetingId}`, body, options);
  return data;
}

/**
 * Detalle de una votación por su identificador.
 *
 * @param {number|string} voteId - Identificador de la votación.
 * @param {{signal?: AbortSignal, timeout?: number}} [options] - Cancelación externa y timeout.
 * @returns {Promise<{vote: object}>} Votación solicitada.
 * @throws {import('./client.js').ApiError} `UNAUTHORIZED` (401), `FORBIDDEN` (403) o `NOT_FOUND` (404).
 */
export async function getVote(voteId, options = {}) {
  const { data } = await get(`/votes/${voteId}`, options);
  return data;
}

/**
 * Edita una votación (solo `PRESIDENT` y solo mientras está en `DRAFT`).
 *
 * @param {number|string} voteId - Identificador de la votación.
 * @param {{title?: string, description?: string|null, opens_at?: string|null, closes_at?: string|null}} body
 *   Cuerpo `VoteUpdateRequest`: al menos un campo y ninguno desconocido;
 *   `description` acepta `null` para vaciarla.
 * @param {{signal?: AbortSignal, timeout?: number}} [options] - Cancelación externa y timeout.
 * @returns {Promise<{vote: object}>} Votación actualizada.
 * @throws {import('./client.js').ApiError} `VALIDATION_ERROR` (400), `FORBIDDEN` (403), `NOT_FOUND` (404) o `CONFLICT` (409) si ya no es `DRAFT`.
 */
export async function updateVote(voteId, body, options = {}) {
  const { data } = await patch(`/votes/${voteId}`, body, options);
  return data;
}

/**
 * Abre o cierra una votación (solo `PRESIDENT`).
 *
 * Transiciones admitidas: `DRAFT → OPEN` y `OPEN → CLOSED`; `CLOSED` es
 * final.
 *
 * @param {number|string} voteId - Identificador de la votación.
 * @param {'DRAFT'|'OPEN'|'CLOSED'} status - Estado destino.
 * @param {{signal?: AbortSignal, timeout?: number}} [options] - Cancelación externa y timeout.
 * @returns {Promise<{vote: object}>} Votación en su nuevo estado.
 * @throws {import('./client.js').ApiError} `VALIDATION_ERROR` (400), `FORBIDDEN` (403), `NOT_FOUND` (404) o `CONFLICT` (409) si la transición no está permitida.
 */
export async function changeVoteStatus(voteId, status, options = {}) {
  const { data } = await patch(`/votes/${voteId}/status`, { status }, options);
  return data;
}

/**
 * Emite el voto del usuario autenticado (solo `NEIGHBOR`, una respuesta
 * por votación).
 *
 * @param {number|string} voteId - Identificador de la votación.
 * @param {'AGREE'|'DISAGREE'|'NULL'} voteOption - Opción elegida;
 *   `NULL` (cadena) es el voto en blanco según el enum del backend
 *   (`VoteOption`: `AGREE`/`DISAGREE`/`NULL`).
 * @param {{signal?: AbortSignal, timeout?: number}} [options] - Cancelación externa y timeout.
 * @returns {Promise<{response: object}>} Respuesta registrada.
 * @throws {import('./client.js').ApiError} `VALIDATION_ERROR` (400), `FORBIDDEN` (403), `NOT_FOUND` (404) o `CONFLICT` (409) si ya votó o la votación no está `OPEN`.
 */
export async function castVote(voteId, voteOption, options = {}) {
  const { data } = await post(`/votes/${voteId}/responses`, { vote_option: voteOption }, options);
  return data;
}

/**
 * Resultados agregados de una votación.
 *
 * El `PRESIDENT` los ve en cualquier estado; el `NEIGHBOR` solo cuando
 * la votación está `CLOSED`.
 *
 * @param {number|string} voteId - Identificador de la votación.
 * @param {{signal?: AbortSignal, timeout?: number}} [options] - Cancelación externa y timeout.
 * @returns {Promise<{vote: object, results: {AGREE: number, DISAGREE: number, NULL: number}, census: number, abstentions: number, total_responses: number, passed: boolean}>} Recuento por opción con censo, abstenciones y resultado (`passed`: a favor por encima del 50 % del censo).
 * @throws {import('./client.js').ApiError} `UNAUTHORIZED` (401), `FORBIDDEN` (403) o `NOT_FOUND` (404).
 */
export async function getVoteResults(voteId, options = {}) {
  const { data } = await get(`/votes/${voteId}/results`, options);
  return data;
}
