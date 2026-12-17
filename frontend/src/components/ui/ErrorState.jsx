import Button from './Button.jsx';
import styles from './ErrorState.module.css';
import WarningIcon from "../../assets/warning.svg?react";

/**
 * Icono por defecto: triángulo de alerta (decorativo, el texto nombra el estado).
 */
const DEFAULT_ICON = (
  <WarningIcon width={40} height={40} />
);

/** Mensaje de reserva cuando ni el error ni la vista aportan texto. */
const FALLBACK_MESSAGE =
  'No se pudo cargar la información. Inténtalo de nuevo en unos segundos.';

/**
 * Estado de error del kit de UI.
 *
 * @param {Object} props
 * @param {{code?: string, message?: string}|string|null} [props.error] - Error normalizado de `src/api/` (o texto directo).
 * @param {import('react').ReactNode} [props.title='No se pudo cargar'] - Título.
 * @param {import('react').ReactNode} [props.message] - Mensaje; por defecto el del error o un texto genérico en español.
 * @param {string} [props.code] - Código a mostrar (si no viene en `error`).
 * @param {import('react').ReactNode} [props.icon] - Icono propio.
 * @param {keyof JSX.IntrinsicElements} [props.titleAs='h2'] - Etiqueta del título.
 * @param {() => void} [props.onRetry] - Reintento: dibuja el botón primario.
 * @param {string} [props.retryLabel='Reintentar'] - Texto del botón.
 * @param {import('react').ReactNode} [props.action] - Acción propia (sustituye al botón).
 * @param {'alert'|'status'|'none'} [props.role='alert'] - Fuerza el rol ARIA.
 * @param {string} [props.className] - Clase adicional para maquetación.
 * @param {import('react').ReactNode} [props.children] - Contenido extra.
 * @returns {JSX.Element} Estado de error accesible.
 */
export default function ErrorState({
  error = null,
  title = 'No se pudo cargar',
  message,
  code,
  icon,
  titleAs: Heading = 'h2',
  onRetry,
  retryLabel = 'Reintentar',
  action,
  role = 'alert',
  className,
  children,
}) {
  const normalizedError = typeof error === 'string' ? { message: error } : error;
  const resolvedMessage =
    message ?? normalizedError?.message ?? FALLBACK_MESSAGE;
  const resolvedCode = code ?? normalizedError?.code ?? null;
  const classes = [styles['error-state'], className]
    .filter(Boolean)
    .join(' ');

  return (
    <div
      className={classes}
      role={role === 'none' ? undefined : role}
    >
      <span className={styles.icon} aria-hidden="true">
        {icon ?? DEFAULT_ICON}
      </span>
      {title ? <Heading className={styles.title}>{title}</Heading> : null}
      <p className={styles.message}>{resolvedMessage}</p>
      {resolvedCode ? (
        <p className={styles.code}>
          Código: <code className={styles['code-value']}>{resolvedCode}</code>
        </p>
      ) : null}
      {children ? <div className={styles.extra}>{children}</div> : null}
      {action ? (
        <div className={styles.action}>{action}</div>
      ) : onRetry ? (
        <div className={styles.action}>
          <Button variant="primary" onClick={onRetry}>
            {retryLabel}
          </Button>
        </div>
      ) : null}
    </div>
  );
}
