import { useId } from 'react';
import styles from './Checkbox.module.css';

/**
 * Casilla de verificación del kit de UI.
 *
 * Estilo propio con `appearance: none` (18 px, borde 1.5 px `#cbd5e1` y
 * marca blanca sobre `#1e3a8a` al marcar) manteniendo el `<input type="checkbox">`
 * nativo para teclado y lector de pantalla.
 *
 * La etiqueta puede llegar de dos formas (sin combinarlas):
 *  - `label` propio: renderiza un `<label>` asociado por `id` (generado con
 *    `useId` si no se pasa uno) — vía recomendada para casillas sueltas;
 *  - dentro de `FormField`: el armazón renderiza su etiqueta y aquí solo
 *    llegan `id`, `aria-describedby` y `aria-invalid`.
 *
 * @param {Object} props
 * @param {string | import('react').ReactNode} [props.label] - Texto de la etiqueta junto a
 *   la casilla (admite nodos JSX, p. ej. enlaces dentro de la frase).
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
