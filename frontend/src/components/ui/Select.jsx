import styles from './Select.module.css';
import ChevronDownIcon from "../../assets/chevron_down.svg?react";

/**
 * Selector nativo del kit de UI.
 *
 * @param {Object} props
 * @param {{value: string, label: string, disabled?: boolean}[]} props.options - Opciones a renderizar como `<option>`.
 * @param {string} [props.id] - Id del control (lo aporta `FormField`).
 * @param {string} [props.className] - Clase adicional para maquetación.
 * @param {Object} [props.rest] - Resto de atributos nativos de `<select>` (`value`, `onChange`, `aria-*`…).
 * @returns {JSX.Element} Selector accesible con chevron.
 */
export default function Select({ options = [], className, ...props }) {
  const classes = [styles.select, className].filter(Boolean).join(' ');

  return (
    <span className={styles.wrapper}>
      <select className={classes} {...props}>
        {options.map((option) => (
          <option key={option.value} value={option.value} disabled={option.disabled}>
            {option.label}
          </option>
        ))}
      </select>
      <ChevronDownIcon className={styles.chevron} width={16} height={16} />
    </span>
  );
}
