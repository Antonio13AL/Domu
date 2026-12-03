import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth.jsx';
import { sanitizeInternalPath } from '../../utils/validators.js';

/**
 * Guarda de ruta protegida.
 *
 * Sin sesión válida redirige a /login conservando el destino original en
 * location.state.from, **sanitizado** para que solo admita rutas internas
 * (nunca `//host`, `/\host`, URLs absolutas ni segmentos `..`).
 *
 * Uso:
 * 
 * <Route element={<ProtectedRoute />}>
 *   <Route index element={<Dashboard />} />
 * </Route>
 *
 * @param {Object} [props]
 * @param {import('react').ReactNode} [props.children] - Contenido alternativo al `Outlet`.
 * @returns {JSX.Element} El contenido si hay sesión; si no, `<Navigate>` a `/login`.
 */
export default function ProtectedRoute({ children }) {
  const { isAuthenticated } = useAuth();
  const location = useLocation();

  if (!isAuthenticated) {
    const from = sanitizeInternalPath(`${location.pathname}${location.search}`);
    return <Navigate to="/login" replace state={{ from }} />;
  }

  return children ?? <Outlet />;
}
