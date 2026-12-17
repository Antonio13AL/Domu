import { useId } from 'react';
import styles from './Checkbox.module.css';

/**
 * Casilla de verificación del kit de UI.
 *
 * @param {Object} props
 * @param {string | import('react').ReactNode} [props.label] - Texto de la etiqueta junto a la casilla (admite nodos JSX, p. ej. enlaces dentro de la frase).
 * @param {string} [props.id] - Id del control (lo aporta `FormField`).
 * @param {string} [props.name] - Nombre del campo en el formulario.
 * @param {boolean} [props.checked] - Valor controlado.
 * @param {(event: Event) => void} [props.onChange] - Cambio de estado.
 * @param {string} [props.className] - Clase adicional para maquetación.
 * @param {Object} [props.rest] - Resto de atributos nativos (`aria-*`, `disabled`…).
 * @returns {JSX.Element} Casilla accesible con etiqueta opcional.
 */
export default function Checkbox({ label, id, className, ...props }) {
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const classes = [styles.checkbox, className].filter(Boolean).join(' ');

  const input = <input id={inputId} type="checkbox" className={classes} {...props} />;

  if (!label) {
    return input;
  }

  return (
    <span className={styles.wrapper}>
      {input}
      <label className={styles.label} htmlFor={inputId}>
        {label}
      </label>
    </span>
  );
}
