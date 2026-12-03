import { Navigate, Outlet, useLocation, useParams } from 'react-router-dom';
import { selectMembership, useCommunityStore } from '../../stores/communityStore.js';

/** Ruta de destino ante un recurso que no pertenece a la comunidad del usuario. */
const FORBIDDEN_PATH = '/403';

/**
 * Guarda de comunidad.
 *
 * Comprueba que el parámetro `communityId` de la ruta coincide con la
 * membresía activa del usuario (`communityStore.membership.id_community`).
 * Si no coincide —o el usuario no tiene comunidad— redirige a `/403`
 * conservando el origen en `location.state.from`.
 *
 * Debe montarse **en una ruta con `:communityId`**: sin parámetro la
 * comparación falla y la guarda deniega el acceso.
 *
 * Uso:
 *
 * <Route element={<CommunityGuard />}>
 *   <Route path="/communities/:communityId/issues" element={<IssuesView />} />
 * </Route>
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
