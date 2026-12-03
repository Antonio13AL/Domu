import { Navigate, Outlet } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth.jsx';

/**
 * Guarda de ruta pública.
 *
 * Si ya hay sesión, redirige a `/` para que `RoleRedirect` resuelva el destino según el rol;
 * así una persona autenticada no vuelve a ver las pantallas de acceso.
 *
 * Uso:
 * 
 * <Route element={<GuestRoute />}>
 *   <Route path="/login" element={<LoginView />} />
 * </Route>
 *
 * @param {Object} [props]
 * @param {import('react').ReactNode} [props.children] - Contenido alternativo al `Outlet`.
 * @returns {JSX.Element} El contenido si no hay sesión; si la hay, `<Navigate>` a `/`.
 */
export default function GuestRoute({ children }) {
  const { isAuthenticated } = useAuth();

  if (isAuthenticated) {
    return <Navigate to="/" replace />;
  }

  return children ?? <Outlet />;
}
