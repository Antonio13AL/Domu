import styles from './Input.module.css';

/**
 * Campo de texto del kit de UI.
 *
 * @param {Object} props
 * @param {string} [props.id] - Id del control (lo aporta `FormField`).
 * @param {string} [props.type='text'] - Tipo nativo (`text`, `email`, `password`…).
 * @param {string} [props.className] - Clase adicional para maquetación.
 * @param {Object} [props.rest] - Resto de atributos nativos de `<input>` (`value`, `onChange`, `placeholder`, `aria-*`…).
 * @returns {JSX.Element} Campo de texto accesible.
 */
export default function Input({ className, type = 'text', ...props }) {
  const classes = [styles.input, className].filter(Boolean).join(' ');

  return <input type={type} className={classes} {...props} />;
}
