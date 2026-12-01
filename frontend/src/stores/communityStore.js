/**
 * Store de comunidad activa (`communityStore`) de Domu.
 *
 * Mantiene dos niveles de información:
 *
 *  - `membership`: contexto de membresía y rol del usuario
 *    (`{ id_community, housing, role }`), fijado por `authStore` al iniciar
 *    sesión y al hidratar; es lo que permite responder «¿a qué comunidad
 *    pertenezco y con qué rol?» sin llamadas a la red.
 *  - `community`: detalle completo de la comunidad activa, cargado con
 *    `loadCommunity()` vía `GET /communities/:id`.
 *
 * `reset()` se invoca desde `authStore.logout()` para que ninguna vista
 * conserve datos de una sesión anterior.
 *
 * No se persiste: todo vive en memoria.
 */
import { create } from 'zustand';

import { getCommunity } from '../api/communitiesApi.js';

/** Selector del detalle de la comunidad activa. */
export const selectCommunity = (state) => state.community;

/** Selector del contexto de membresía/rol. */
export const selectMembership = (state) => state.membership;

/** Selector del estado de carga (`idle | loading | loaded | error`). */
export const selectCommunityStatus = (state) => state.status;

/**
 * Store de comunidad de Domu.
 *
 * @typedef {{id_community: number|string, housing?: string|null, role?: string}} Membership
 */
export const useCommunityStore = create((set, get) => ({
  /** Detalle completo de la comunidad (`null` sin cargar). */
  community: null,
  /** Contexto de membresía/rol del usuario (`null` sin comunidad). */
  membership: null,
  /** Ciclo de carga del detalle: `idle | loading | loaded | error`. */
  status: 'idle',
  /** Último error de carga (transitorio). */
  error: null,

  /**
   * Fija el contexto de membresía/rol sin llamada a la API.
   * Se alimenta de la sesión (`/auth/me` o el usuario devuelto por el login).
   *
   * @param {Membership|null} membership - Membresía activa o `null`/vacía
   *   (`id_community` ausente) para limpiar el contexto.
   */
  setMembership(membership) {
    if (!membership || membership.id_community === null || membership.id_community === undefined) {
      set({ membership: null, community: null, status: 'idle', error: null });
      return;
    }

    set({
      membership: { ...membership },
      error: null,
      status: get().community ? 'loaded' : 'idle',
    });
  },

  /**
   * Carga el detalle de la comunidad activa contra `GET /communities/:id`.
   *
   * @param {number|string} communityId - Identificador de la comunidad.
   * @param {{signal?: AbortSignal, timeout?: number}} [options] - Cancelación y timeout.
   * @returns {Promise<object>} Comunidad cargada.
   * @throws {import('../api/client.js').ApiError} `UNAUTHORIZED`, `FORBIDDEN`
   *   o `NOT_FOUND`; el store queda en `status: 'error'`.
   */
  async loadCommunity(communityId, options = {}) {
    if (communityId === null || communityId === undefined) {
      throw new TypeError('loadCommunity requiere un identificador de comunidad.');
    }

    set({ status: 'loading', error: null });
    try {
      const { community } = await getCommunity(communityId, options);
      set({ community, status: 'loaded', error: null });
      return community;
    } catch (error) {
      set({ status: 'error', error: error?.message || 'No se pudo cargar la comunidad.' });
      throw error;
    }
  },

  /** Limpia la comunidad, la membresía y el estado (logout). */
  reset() {
    set({ community: null, membership: null, status: 'idle', error: null });
  },
}));
