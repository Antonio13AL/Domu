import styles from './Textarea.module.css';

/**
 * Área de texto del kit de UI.
 *
 * Igual que `Input`: control nativo sin lógica, que refleja `id`,
 * `aria-describedby` y `aria-invalid` recibidos desde `FormField` o desde
 * el consumidor. Altura mínima de 96 px con redimensionado vertical.
 *
 * @param {Object} props
 * @param {string} [props.id] - Id del control (lo aporta `FormField`).
 * @param {number} [props.rows=4] - Filas visibles iniciales.
 * @param {string} [props.className] - Clase adicional para maquetación.
 * @param {Object} [props.rest] - Resto de atributos nativos de `<textarea>`
 *   (`value`, `onChange`, `placeholder`, `aria-*`…).
 * @returns {JSX.Element} Área de texto accesible.
 */
export default function Textarea({ className, rows = 4, ...props }) {
  const classes = [styles.textarea, className].filter(Boolean).join(' ');

  return <textarea rows={rows} className={classes} {...props} />;
}
