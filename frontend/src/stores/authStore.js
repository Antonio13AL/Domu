/**
 * Store de autenticación (`authStore`) de Domu.
 *
 * Sesión mínima: `token` y `user` — lo único que se persiste en
 * `localStorage` — más los campos transitorios `status` y `error`,
 * que jamás se guardan (`partialize`).
 *
 * El cliente HTTP no importa este store: el cableado real se hace en
 * `main.jsx` mediante `registerAuthContext({ getToken, onUnauthorized })`,
 * lo que evita el ciclo `authStore` ↔ `client`. La redirección a
 * `/login` ante un `401` la resuelven los guards de rutas.
 *
 */
import { create } from 'zustand';
import { persist } from 'zustand/middleware';

import { login as apiLogin } from '../api/authApi.js';

/**
 * Store de sesión de Domu.
 *
 * @typedef {'idle'|'loading'|'authenticated'|'error'} AuthStatus
 */
export const useAuthStore = create(
  persist(
    (set) => ({
      /** Usuario autenticado (`null` sin sesión). */
      user: null,
      /** JWT de la sesión (`null` sin sesión). */
      token: null,
      /** Ciclo de la sesión: `idle | loading | authenticated | error`. */
      status: 'idle',
      /** Último error de acceso (transitorio, no se persiste). */
      error: null,

      /**
       * Fija la sesión sin llamada a la API.
       *
       * @param {{token: string, user: object}} session - Token y usuario seguros.
       */
      setSession({ token, user }) {
        set({ token, user, status: 'authenticated', error: null });
      },

      /**
       * Inicia sesión contra `POST /auth/login`.
       *
       * @param {{email: string, password: string}} credentials - Credenciales de acceso.
       * @returns {Promise<{token: string, user: object}>} Sesión creada.
       * @throws {import('../api/client.js').ApiError} Error normalizado; el store queda en `status: 'error'`.
       */
      async login(credentials) {
        set({ status: 'loading', error: null });
        try {
          const session = await apiLogin(credentials);
          set({ ...session, status: 'authenticated', error: null });
          return session;
        } catch (error) {
          set({ status: 'error', error: error?.message || 'No se pudo iniciar sesión.' });
          throw error;
        }
      },

      /** Cierra la sesión: limpia token, usuario y error. */
      logout() {
        set({ user: null, token: null, status: 'idle', error: null });
      },
    }),
    {
      // Clave de la sesión en localStorage.
      name: 'domu-auth',
      // Solo `token` y `user` sobreviven a la recarga: `status` y
      // `error` son transitorios y no se escriben en localStorage.
      partialize: (state) => ({ token: state.token, user: state.user }),
    },
  ),
);
