import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth.jsx';
import { resolveHomePath } from '../../utils/permissions.js';

/**
 * Guarda de destino por rol.
 *
 * Resuelve la ruta de entrada del usuario a partir de su rol mediante
 * `resolveHomePath()` y navega hacia ella si aún no está allí; si ya lo está,
 * renderiza el contenido. Sin sesión, redirige a `/login`.
 *
 * Se monta en la ruta índice para que `GuestRoute` (que manda a `/`) y el
 * retorno del login converjan en el mismo destino por rol.
 *
 * Uso:
 *
 * <Route index element={<RoleRedirect><Dashboard /></RoleRedirect>} />
 *
 *
 * @param {Object} props
 * @param {import('react').ReactNode} props.children - Contenido a mostrar cuando ya se está en el destino.
 * @returns {JSX.Element} Navegación al destino del rol o el contenido.
 */
export default function RoleRedirect({ children }) {
  const { isAuthenticated, role } = useAuth();
  const location = useLocation();

  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }

  const home = resolveHomePath(role);
  if (location.pathname !== home) {
    return <Navigate to={home} replace />;
  }

  return children ?? <Outlet />;
}
