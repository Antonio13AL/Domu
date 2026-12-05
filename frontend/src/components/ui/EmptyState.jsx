import styles from './EmptyState.module.css';

/**
 * Icono por defecto: bandeja vacía (decorativo, el texto nombra el estado).
 */
const DEFAULT_ICON = (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    width="40"
    height="40"
    viewBox="0 0 24 24"
    fill="currentColor"
    aria-hidden="true"
    focusable="false"
  >
    <path d="M19,3H5C3.89,3 3,3.89 3,5V19A2,2 0 0,0 5,21H19A2,2 0 0,0 21,19V5C21,3.89 20.1,3 19,3M19,19H5V5H19V19M17,12H14V15H10V12H7L12,7L17,12Z" />
  </svg>
);

/**
 * Estado vacío del kit de UI.
 *
 * Se muestra cuando una lista o sección no tiene resultados: icono
 * consistente, mensaje en español claro y, opcionalmente, una acción
 * primaria (`action`, p. ej. un `Button` para «Crear la primera…»).
 *
 * Se renderiza como `<div>` (sin landmark propio). El título usa
 * `titleAs` con `'h2'` por defecto para encajar bajo el `h1` de la
 * vista; si se anida dentro de una tarjeta u otra sección, ajusta el
 * nivel para no saltarte la jerarquía de encabezados.
 *
 * @param {Object} props
 * @param {import('react').ReactNode} [props.icon] - Icono propio
 *   (decorativo); por defecto, bandeja vacía.
 * @param {import('react').ReactNode} [props.title] - Título del estado.
 * @param {keyof JSX.IntrinsicElements} [props.titleAs='h2'] - Etiqueta
 *   del título (`'h2'`, `'h3'`… según la jerarquía de la vista).
 * @param {import('react').ReactNode} [props.action] - Acción primaria
 *   (botón o enlace) mostrada bajo el mensaje.
 * @param {string} [props.className] - Clase adicional para maquetación.
 * @param {import('react').ReactNode} [props.children] - Mensaje descriptivo.
 * @returns {JSX.Element} Estado vacío accesible.
 */
export default function EmptyState({
  icon,
  title,
  titleAs: Heading = 'h2',
  action,
  className,
  children,
}) {
  const classes = [styles['empty-state'], className].filter(Boolean).join(' ');

  return (
    <div className={classes}>
      <span className={styles.icon} aria-hidden="true">
        {icon ?? DEFAULT_ICON}
      </span>
      {title ? <Heading className={styles.title}>{title}</Heading> : null}
      {children ? <p className={styles.message}>{children}</p> : null}
      {action ? <div className={styles.action}>{action}</div> : null}
    </div>
  );
}
