import { Navigate, useLocation } from 'react-router-dom';

/** Ruta de destino cuando el backend responde `403`. */
const FORBIDDEN_PATH = '/403';

/**
 * Guarda de propiedad.
 *
 * @param {Object} props
 * @param {{status?: number, code?: string}|null} [props.error] - Error devuelto por `src/api/`.
 * @param {import('react').ReactNode} [props.children] - Contenido mientras no haya `403`.
 * @returns {JSX.Element} El contenido o `<Navigate>` a `/403`.
 */
export default function OwnerGuard({ error, children }) {
  const location = useLocation();

  const forbidden = error?.status === 403 || error?.code === 'FORBIDDEN';
  if (forbidden) {
    const from = `${location.pathname}${location.search}`;
    return <Navigate to={FORBIDDEN_PATH} replace state={{ from }} />;
  }

  return children ?? null;
}
