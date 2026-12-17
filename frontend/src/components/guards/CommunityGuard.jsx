import { Navigate, Outlet, useLocation, useParams } from 'react-router-dom';
import { selectMembership, useCommunityStore } from '../../stores/communityStore.js';

/** Ruta de destino ante un recurso que no pertenece a la comunidad del usuario. */
const FORBIDDEN_PATH = '/403';

/**
 * Guarda de comunidad.
 *
 * @param {Object} [props]
 * @param {import('react').ReactNode} [props.children] - Contenido alternativo al `Outlet`.
 * @returns {JSX.Element} El contenido si la comunidad coincide; si no, `<Navigate>` a `/403`.
 */
export default function CommunityGuard({ children }) {
  const { communityId } = useParams();
  const location = useLocation();
  const membership = useCommunityStore(selectMembership);

  const assignedId = membership?.id_community;
  const matches =
    assignedId !== null &&
    assignedId !== undefined &&
    communityId !== undefined &&
    String(assignedId) === String(communityId);

  if (!matches) {
    const from = `${location.pathname}${location.search}`;
    return <Navigate to={FORBIDDEN_PATH} replace state={{ from }} />;
  }

  return children ?? <Outlet />;
}
