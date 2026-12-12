/**
 * Hook `useAuth`: acceso directo a `authStore` con helpers de rol.
 *
 * Devuelve únicamente lo que una vista necesita para decidir qué renderizar:
 * datos de sesión, estado de hidratación y comprobación de roles.
 *
 * const { user, isAuthenticated, hasRole, logout } = useAuth();
 * if (!isAuthenticated) return <Navigate to="/login" replace />;
 * 
 */
import { useCallback } from 'react';

import { useAuthStore } from '../stores/authStore.js';

/**
 * Lee la sesión actual y expone sus acciones.
 *
 * @returns {{
 *   user: object|null,
 *   token: string|null,
 *   status: 'idle'|'loading'|'authenticated'|'error',
 *   error: string|null,
 *   isHydrating: boolean,
 *   isAuthenticated: boolean,
 *   role: string|null,
 *   hasRole: (role: string|string[]) => boolean,
 *   login: (credentials: object) => Promise<object>,
 *   register: (credentials: object) => Promise<object>,
 *   logout: () => void,
 *   hydrate: () => Promise<object|null>
 * }}
 */
export function useAuth() {
  const user = useAuthStore((state) => state.user);
  const token = useAuthStore((state) => state.token);
  const status = useAuthStore((state) => state.status);
  const error = useAuthStore((state) => state.error);
  const isHydrating = useAuthStore((state) => state.isHydrating);
  const login = useAuthStore((state) => state.login);
  const register = useAuthStore((state) => state.register);
  const logout = useAuthStore((state) => state.logout);
  const hydrate = useAuthStore((state) => state.hydrate);

  // Identidad estable: evita re-renderizados por cambiar de función.
  const hasRole = useCallback((role) => useAuthStore.getState().hasRole(role), []);

  return {
    user,
    token,
    status,
    error,
    isHydrating,
    isAuthenticated: Boolean(token),
    role: user?.role ?? null,
    hasRole,
    login,
    register,
    logout,
    hydrate,
  };
}

export default useAuth;
