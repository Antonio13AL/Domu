import styles from "./Button.module.css";

/**
 * Botón del kit de UI.
 *
 * @param {Object} props
 * @param {'primary'|'secondary'|'ghost'|'success'} [props.variant='primary'] - Variante visual.
 * @param {'button'|'submit'|'reset'} [props.type='button'] - Tipo nativo del botón.
 * @param {boolean} [props.fullWidth] - Ocupa todo el ancho disponible.
 * @param {boolean} [props.disabled] - Estado deshabilitado (también llega por resto de props).
 * @param {string} [props.className] - Clase adicional para maquetación del consumidor.
 * @param {import('react').ReactNode} props.children - Contenido (texto e iconos).
 * @param {Object} [props.rest] - Resto de atributos nativos de `<button>`.
 * @returns {JSX.Element} Botón accesible.
 */
export default function Button({
  variant = "primary",
  type = "button",
  fullWidth = false,
  className,
  children,
  ...props
}) {
  const classes = [
    styles.button,
    styles[`variant-${variant}`],
    fullWidth ? styles["full-width"] : null,
    className,
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <button type={type} className={classes} {...props}>
      {children}
    </button>
  );
}
