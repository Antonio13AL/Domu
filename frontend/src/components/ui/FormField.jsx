import { useId } from 'react';
import styles from './FormField.module.css';

/**
 * Campo de formulario con etiqueta, texto de ayuda y error.
 *
 * @param {Object} props
 * @param {string | import('react').ReactNode} props.label - Texto visible de la etiqueta (admite nodos JSX, p. ej. un chip junto al rótulo).
 * @param {(field: {id: string, 'aria-describedby'?: string, 'aria-invalid'?: 'true', required?: true}) => import('react').ReactNode} props.children - Función que renderiza el control con los atributos ya cableados.
 * @param {string} [props.hint] - Texto de ayuda opcional.
 * @param {string} [props.error] - Mensaje de error; su presencia marca el control como inválido.
 * @param {boolean} [props.required] - Marca el campo como obligatorio (asterisco + `required`).
 * @param {string} [props.className] - Clase adicional para maquetación.
 * @returns {JSX.Element} Bloque de campo accesible.
 */
export default function FormField({ label, children, hint, error, required = false, className }) {
  const uid = useId();
  const controlId = `${uid}-control`;
  const hintId = hint ? `${uid}-hint` : undefined;
  const errorId = error ? `${uid}-error` : undefined;
  const describedBy = [hintId, errorId].filter(Boolean).join(' ') || undefined;

  const fieldProps = {
    id: controlId,
    'aria-describedby': describedBy,
    'aria-invalid': error ? 'true' : undefined,
    ...(required ? { required: true } : {}),
  };

  const classes = [styles.field, className].filter(Boolean).join(' ');

  return (
    <div className={classes}>
      <label className={styles.label} htmlFor={controlId}>
        {label}
        {required ? (
          <span className={styles.required} aria-hidden="true">
            {' '}
            *
          </span>
        ) : null}
      </label>

      {children(fieldProps)}

      {hint ? (
        <p id={hintId} className={styles.hint}>
          {hint}
        </p>
      ) : null}

      {error ? (
        <p id={errorId} className={styles.error}>
          {error}
        </p>
      ) : null}
    </div>
  );
}
