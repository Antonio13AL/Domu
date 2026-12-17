import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth.jsx';
import { resolveHomePath } from '../../utils/permissions.js';

/**
 * Guarda de destino por rol.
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
