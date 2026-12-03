import { Navigate, useLocation } from 'react-router-dom';

/** Ruta de destino cuando el backend responde `403`. */
const FORBIDDEN_PATH = '/403';

/**
 * Guarda de propiedad.
 *
 * No se monta en el árbol de rutas: se usa dentro de una vista para
 * reaccionar a la respuesta del backend. Si la llamada devuelve `403`
 * (`status` o `code` `FORBIDDEN`), sustituye el contenido por una navegación
 * a `/403` conservando el origen en `location.state.from`.
 *
 * El backend sigue siendo la autoridad: esta guarda solo evita dejar en
 * pantalla un detalle al que el usuario no debería llegar.
 *
 * Uso:
 *
 * const { data, error, loading } = useApi(getIssue, id);
 * if (loading) return <Skeleton />;
 * if (error && !isForbidden(error)) return <ErrorState error={error} />;
 * return <OwnerGuard error={error}><IssueDetail issue={data} /></OwnerGuard>;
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
