import styles from './IconButton.module.css';

/**
 * Botón cuadrático de solo icono del kit de UI.
 *
 * El nombre accesible lo aporta obligatoriamente `label` (WCAG 2.2 AA:
 * todo control sin texto visible necesita nombre accesible). El icono se
 * envuelve en un `span` oculto para lectores de pantalla, de modo que la
 * etiqueta no se contamine con el contenido SVG.
 *
 * Altura 40 px (misma línea base que `Button`).
 *
 * @param {Object} props
 * @param {string} props.label - Nombre accesible en español (p. ej. «Cerrar»).
 * @param {'primary'|'secondary'|'ghost'} [props.variant='secondary'] - Variante visual.
 * @param {'button'|'submit'|'reset'} [props.type='button'] - Tipo nativo del botón.
 * @param {boolean} [props.disabled] - Estado deshabilitado.
 * @param {string} [props.className] - Clase adicional para maquetación.
 * @param {import('react').ReactNode} props.children - Icono (SVG decorativo).
 * @param {Object} [props.rest] - Resto de atributos nativos de `<button>`.
 * @returns {JSX.Element} Botón de icono accesible.
 */
export default function IconButton({
  label,
  variant = 'secondary',
  type = 'button',
  className,
  children,
  ...props
}) {
  const classes = [
    styles['icon-button'],
    styles[`variant-${variant}`],
    className,
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <button type={type} className={classes} aria-label={label} {...props}>
      <span className={styles['icon-button__content']} aria-hidden="true">
        {children}
      </span>
    </button>
  );
}
