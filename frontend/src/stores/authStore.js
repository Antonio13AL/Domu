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

import { getMe, login as apiLogin, register as apiRegister } from '../api/authApi.js';
import { useCommunityStore } from './communityStore.js';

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
       * Actualiza el usuario en sesión sin tocar el token (p. ej.
       * tras `PATCH /auth/me`); el `partialize` lo persiste igual
       * que el resto de la sesión.
       *
       * @param {object} user - Usuario seguro actualizado.
       */
      setUser(user) {
        set({ user });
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
          // Contexto de membresía/rol de la nueva sesión.
          useCommunityStore.getState().setMembership({
            id_community: session.user?.id_community ?? null,
            housing: session.user?.housing ?? null,
            role: session.user?.role ?? null,
          });
          return session;
        } catch (error) {
          set({ status: 'error', error: error?.message || 'No se pudo iniciar sesión.' });
          throw error;
        }
      },
      /**
       * Registra una cuenta nueva contra `POST /auth/register` y fija
       * la sesión con el `201 { token, user }`.
       *
       * Compone la membresía desde el usuario recién creado: el
       * `invite_code` es **obligatorio** y el backend vincula la
       * comunidad en el alta (`id_community`/`housing` del usuario).
       *
       * A diferencia de `login`, el store no retiene el mensaje de
       * error: el alta pinta sus errores en la vista, que necesita
       * `code`/`details` para mapear código y campo, y así un fallo de
       * registro no se cuelga en `LoginView` vía el estado compartido.
       * El store vuelve a `idle` (listo para reintentar) y relanza el
       * `ApiError`.
       *
       * @param {{name: string, surname: string, email: string, password: string, phone?: string|null, invite_code: string|null}} credentials
       *   Cuerpo `RegisterRequest`.
       * @returns {Promise<{token: string, user: object}>} Sesión creada.
       * @throws {import('../api/client.js').ApiError} Error normalizado; el store queda en `status: 'idle'`.
       */
      async register(credentials) {
        set({ status: 'loading', error: null });
        try {
          const session = await apiRegister(credentials);
          set({ ...session, status: 'authenticated', error: null });
          // Contexto de membresía/rol de la nueva sesión (espejo de login).
          useCommunityStore.getState().setMembership({
            id_community: session.user?.id_community ?? null,
            housing: session.user?.housing ?? null,
            role: session.user?.role ?? null,
          });
          return session;
        } catch (error) {
          set({ status: 'idle', error: null });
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
          const { user, communities = [] } = await getMe();
          set({ user, status: 'authenticated', isHydrating: false, error: null });
          // Contexto de membresía/rol a partir de `/auth/me`.
          const [active] = communities;
          useCommunityStore.getState().setMembership(
            active
              ? { ...active, role: user.role }
              : { id_community: user.id_community, housing: user.housing, role: user.role },
          );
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
            // Sesión inválida: la comunidad activa también se descarta.
            useCommunityStore.getState().reset();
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
        // La comunidad activa no sobrevive a la sesión.
        useCommunityStore.getState().reset();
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
