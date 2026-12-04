import styles from './Input.module.css';

/**
 * Campo de texto del kit de UI.
 *
 * Control nativo sin lógica propia: recibe `id`, `aria-describedby` y
 * `aria-invalid` desde `FormField` (o directamente del consumidor) y los
 * refleja en el DOM. El borde rojo del estado inválido se aplica con el
 * selector `[aria-invalid='true']` del CSS Module.
 *
 * Altura 42 px, borde `#e2e8f0`, foco `#2563eb` con anillo
 * `0 0 0 3px rgba(37, 99, 235, 0.12)`.
 *
 * @param {Object} props
 * @param {string} [props.id] - Id del control (lo aporta `FormField`).
 * @param {string} [props.type='text'] - Tipo nativo (`text`, `email`, `password`…).
 * @param {string} [props.className] - Clase adicional para maquetación.
 * @param {Object} [props.rest] - Resto de atributos nativos de `<input>`
 *   (`value`, `onChange`, `placeholder`, `aria-*`…).
 * @returns {JSX.Element} Campo de texto accesible.
 */
export default function Input({ className, type = 'text', ...props }) {
  const classes = [styles.input, className].filter(Boolean).join(' ');

  return <input type={type} className={classes} {...props} />;
}
