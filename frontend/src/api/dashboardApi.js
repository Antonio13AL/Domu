/**
 * Módulo del panel de la API de Domu (`/dashboard`).
 */
import { get } from './client.js';

/**
 * Resumen de KPIs del panel para el rol autenticado.
 *
 * @param {{signal?: AbortSignal, timeout?: number}} [options] - Cancelación externa y timeout.
 * @returns {Promise<{summary: {role: 'NEIGHBOR'|'PRESIDENT', generated_at: string, kpis: object}}}> Resumen con el bloque `kpis` del rol.
 * @throws {import('./client.js').ApiError} `UNAUTHORIZED` (401) o `FORBIDDEN` (403) si no hay comunidad activa.
 */
export async function getSummary(options = {}) {
  const { data } = await get('/dashboard/summary', options);
  return data;
}
