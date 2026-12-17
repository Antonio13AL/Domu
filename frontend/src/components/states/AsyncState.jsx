import ErrorState from '../ui/ErrorState.jsx';
import EmptyState from '../ui/EmptyState.jsx';
import Skeleton from '../ui/Skeleton.jsx';
import styles from './AsyncState.module.css';

/**
 * Predeterminado: sin datos aún, lista vacía o cadena en blanco.
 *
 * @param {unknown} value - Valor de `data`.
 * @returns {boolean} `true` si no hay nada que mostrar.
 */
function defaultIsEmpty(value) {
  if (value == null) return true;
  if (Array.isArray(value)) return value.length === 0;
  if (typeof value === 'string') return value.trim() === '';
  return false;
}

/**
 * Patrón único de estados `loading`/`empty`/`error` sobre `useApi`.
 *
 * @param {Object} props
 * @param {boolean} [props.loading=false] - `loading` de `useApi`.
 * @param {{code?: string, message?: string}|Error|string|null} [props.error=null] - `error` de `useApi` (`ApiError` normalizado o texto).
 * @param {unknown} [props.data=null] - `data` de `useApi`.
 * @param {() => void} [props.onRetry] - Reintento (p. ej. `refetch`).
 * @param {(value: unknown) => boolean} [props.isEmpty] - Predicado de vacío propio; por defecto `defaultIsEmpty`.
 * @param {import('react').ReactNode} [props.skeleton] - Placeholder de carga personalizado (va envuelto en la región `role="status"`).
 * @param {import('react').ReactNode} [props.empty] - Estado vacío personalizado; por defecto `EmptyState` "Sin resultados".
 * @param {import('react').ReactNode | ((data: unknown) => import('react').ReactNode)} [props.children] - Contenido listo: render prop recibe `data`, o nodo directo.
 * @returns {JSX.Element} Estado activo de la vista.
 */
export default function AsyncState({
  loading = false,
  error = null,
  data = null,
  onRetry,
  isEmpty,
  skeleton,
  empty,
  children,
}) {
  // Carga mientras hay petición en vuelo o aún no hay datos (sin error): evita el destello de "vacío" en la primera pintura.
  const showLoading = loading || (error == null && data == null);

  if (showLoading) {
    return (
      <div className={styles.loading} role="status" aria-live="polite">
        <span className="sr-only">Cargando…</span>
        {skeleton ?? <Skeleton lines={3} />}
      </div>
    );
  }

  if (error) {
    return <ErrorState error={error} onRetry={onRetry} />;
  }

  const checkEmpty = isEmpty ?? defaultIsEmpty;
  if (checkEmpty(data)) {
    return (
      empty ?? (
        <EmptyState title="Sin resultados">
          Todavía no hay nada que mostrar.
        </EmptyState>
      )
    );
  }

  return typeof children === 'function' ? children(data) : children;
}
