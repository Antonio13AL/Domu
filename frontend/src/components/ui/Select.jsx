import styles from './Select.module.css';

/**
 * Selector nativo del kit de UI.
 *
 * Usa el `<select>` del navegador (teclado y lector de pantalla de serie)
 * y sustituye su flecha por un chevron SVG decorativo con `appearance: none`.
 * El nombre accesible lo aporta `FormField` (o un `label` propio) mediante
 * `id`; las opciones llegan en `options`.
 *
 * Altura 42 px y mismos estados de foco/inválido que `Input`.
 *
 * @param {Object} props
 * @param {{value: string, label: string, disabled?: boolean}[]} props.options -
 *   Opciones a renderizar como `<option>`.
 * @param {string} [props.id] - Id del control (lo aporta `FormField`).
 * @param {string} [props.className] - Clase adicional para maquetación.
 * @param {Object} [props.rest] - Resto de atributos nativos de `<select>`
 *   (`value`, `onChange`, `aria-*`…).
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
      <svg
        className={styles.chevron}
        width="16"
        height="16"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
        focusable="false"
      >
        <path d="m6 9 6 6 6-6" />
      </svg>
    </span>
  );
}
