import styles from './Badge.module.css';

/**
 * Insignia (chip) del kit de UI.
 *
 * Variantes semánticas con color y texto (WCAG 1.4.1: nunca solo color):
 *  - `success`: aprobada/resuelta (verde) — con `dot` añade el punto esmeralda 
 * (`#059669`);
 *  - `warning`: pendiente/en revisión (ámbar);
 *  - `danger`: rechazada (rojo);
 *  - `info`: en curso/información (azul);
 *  - `neutral`: identificador de unidad/activo — `label-sm` en mayúsculas.
 *
 * @param {Object} props
 * @param {'success'|'warning'|'danger'|'info'|'neutral'} [props.variant='neutral'] - Variante semántica.
 * @param {boolean} [props.dot] - Muestra el punto de estado delante del texto.
 * @param {string} [props.className] - Clase adicional para maquetación.
 * @param {import('react').ReactNode} props.children - Texto de la insignia.
 * @returns {JSX.Element} Insignia accesible.
 */
export default function Badge({ variant = 'neutral', dot = false, className, children }) {
  const classes = [
    styles.badge,
    styles[`variant-${variant}`],
    className,
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <span className={classes}>
      {dot ? <span className={styles.dot} aria-hidden="true" /> : null}
      {children}
    </span>
  );
}
