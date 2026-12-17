import styles from './EmptyState.module.css';
import InboxIcon from "../../assets/inbox.svg?react";

/**
 * Icono por defecto: bandeja vacía (decorativo, el texto nombra el estado).
 */
const DEFAULT_ICON = (
  <InboxIcon width={40} height={40} />
);

/**
 * Estado vacío del kit de UI.
 *
 * @param {Object} props
 * @param {import('react').ReactNode} [props.icon] - Icono propio (decorativo); por defecto, bandeja vacía.
 * @param {import('react').ReactNode} [props.title] - Título del estado.
 * @param {keyof JSX.IntrinsicElements} [props.titleAs='h2'] - Etiqueta del título (`'h2'`, `'h3'`… según la jerarquía de la vista).
 * @param {import('react').ReactNode} [props.action] - Acción primaria (botón o enlace) mostrada bajo el mensaje.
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
