/**
 * Módulo del panel de la API de Domu (`/dashboard`).
 *
 * Expone el resumen de KPIs del usuario autenticado. La comunidad no
 * viaja en la ruta: el backend la resuelve con `users.id_community` y
 * devuelve el bloque `kpis` propio del rol (`NEIGHBOR` o `PRESIDENT`).
 * Quien no pertenece a ninguna comunidad activa recibe `FORBIDDEN`.
 *
 * Todas las funciones devuelven el contenido de `data` (el cliente ya
 * entrega el sobre `{ status, data }`), y aceptan `options` para propagar
 * `AbortSignal` y timeout.
 *
 * Regla del proyecto: ninguna vista ni componente llama a `fetch`
 * directamente; toda petición pasa por `client.js`.
 */
import { get } from './client.js';

/**
 * Resumen de KPIs del panel para el rol autenticado.
 *
 * `NEIGHBOR` recibe: `open_issues`, `pending_votes`, `next_meeting` y
 * `next_booking`. `PRESIDENT` recibe: `open_issues`, `pending_bookings`,
 * `issues_by_status`, `bookings_by_status`, `active_members`
 * (`{ total, by_role }`), `upcoming_meetings` y `open_votes`.
 *
 * @param {{signal?: AbortSignal, timeout?: number}} [options] - Cancelación externa y timeout.
 * @returns {Promise<{summary: {role: 'NEIGHBOR'|'PRESIDENT', generated_at: string, kpis: object}}}> Resumen con el bloque `kpis` del rol.
 * @throws {import('./client.js').ApiError} `UNAUTHORIZED` (401) o `FORBIDDEN` (403) si no hay comunidad activa.
 */
export async function getSummary(options = {}) {
  const { data } = await get('/dashboard/summary', options);
  return data;
}
