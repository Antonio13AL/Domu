/**
 * Store de autenticación (`authStore`) de Domu.
 *
 * Sesión mínima: `token` y `user` — lo único que se persiste en
 * `localStorage` — más los campos transitorios `status`, `error` e
 * `isHydrating`, que jamás se guardan (`partialize`).
 *
 * El cliente HTTP no importa este store: el cableado real se hace en
 * `main.jsx` mediante `registerAuthContext({ getToken, onUnauthorized })`,
 * lo que evita el ciclo `authStore` ↔ `client`. La redirección a
 * `/login` ante un `401` la resuelven los guards de rutas.
 *
 * `hydrate()` revalida el token persistido contra `GET /auth/me`
 * al arrancar la aplicación y expone `isAuthenticated()` / `hasRole()`.
 */
import { create } from 'zustand';
import { persist } from 'zustand/middleware';

import { getMe, login as apiLogin } from '../api/authApi.js';

/**
 * Store de sesión de Domu.
 *
 * @typedef {'idle'|'loading'|'authenticated'|'error'} AuthStatus
 */
export const useAuthStore = create(
  persist(
    (set, get) => ({
      /** Usuario autenticado (`null` sin sesión). */
      user: null,
      /** JWT de la sesión (`null` sin sesión). */
      token: null,
      /** Ciclo de la sesión: `idle | loading | authenticated | error`. */
      status: 'idle',
      /** Último error de acceso (transitorio, no se persiste). */
      error: null,
      /** Indica que `hydrate()` está comprobando el token contra `/auth/me`. */
      isHydrating: false,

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

      /**
       * Revalida la sesión persistida contra `GET /auth/me`.
       *
       * - Sin token: no llama a la API y deja la tienda en `idle`.
       * - Token válido: actualiza `user` y fija `authenticated`.
       * - Token inválido o cuenta desactivada (`401`): purga la sesión.
       * - Fallo transitorio (red, timeout, `5xx`): conserva `token`/`user`
       *   y publica el mensaje en `error` sin lanzar, para no romper el
       *   arranque de la aplicación.
       *
       * @returns {Promise<object|null>} Usuario revalidado o `null`.
       */
      async hydrate() {
        const { token } = get();
        if (!token) {
          set({ isHydrating: false, status: 'idle', error: null });
          return null;
        }

        set({ isHydrating: true, error: null });
        try {
          const { user } = await getMe();
          set({ user, status: 'authenticated', isHydrating: false, error: null });
          return user;
        } catch (error) {
          const invalidSession = error?.status === 401 || error?.code === 'UNAUTHORIZED';

          if (invalidSession) {
            set({
              user: null,
              token: null,
              status: 'idle',
              error: null,
              isHydrating: false,
            });
            return null;
          }

          set({
            isHydrating: false,
            status: get().user ? 'authenticated' : 'idle',
            error: error?.message || 'No se pudo actualizar la sesión.',
          });
          return null;
        }
      },

      /**
       * ¿Hay sesión activa? (token presente).
       *
       * @returns {boolean} `true` si existe token en la tienda.
       */
      isAuthenticated() {
        return Boolean(get().token);
      },

      /**
       * Comprueba el rol del usuario autenticado.
       *
       * @param {string|string[]} role - Un rol (`'PRESIDENT'`) o una lista permitida.
       * @returns {boolean} `true` si el usuario tiene ese rol.
       */
      hasRole(role) {
        const { user } = get();
        if (!user?.role) return false;
        return Array.isArray(role) ? role.includes(user.role) : user.role === role;
      },

      /** Cierra la sesión: limpia token, usuario, error e hidratación. */
      logout() {
        set({ user: null, token: null, status: 'idle', error: null, isHydrating: false });
      },
    }),
    {
      // Clave de la sesión en localStorage.
      name: 'domu-auth',
      // Solo `token` y `user` sobreviven a la recarga: `status`,
      // `error` e `isHydrating` son transitorios y no se escriben.
      partialize: (state) => ({ token: state.token, user: state.user }),
    },
  ),
);
