import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth.jsx';
import { isRoleAllowed } from '../../utils/permissions.js';

/** Ruta de destino ante un rol no autorizado (vista `403`). */
const FORBIDDEN_PATH = '/403';

/**
 * Guarda de roles.
 *
 * @param {Object} props
 * @param {readonly string[]} props.allowedRoles - Roles admitidos (`NEIGHBOR` | `PRESIDENT`).
 * @param {import('react').ReactNode} [props.children] - Contenido alternativo al `Outlet`.
 * @returns {JSX.Element} El contenido si el rol está permitido; si no, `<Navigate>` a `/403`.
 */
export default function AllowedRoles({ allowedRoles, children }) {
  const { role } = useAuth();
  const location = useLocation();

  if (!isRoleAllowed(role, allowedRoles) && location.pathname !== FORBIDDEN_PATH) {
    const from = `${location.pathname}${location.search}`;
    return <Navigate to={FORBIDDEN_PATH} replace state={{ from }} />;
  }

  return children ?? <Outlet />;
}
