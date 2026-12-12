import { useId } from 'react';
import styles from './FormField.module.css';

/**
 * Campo de formulario con etiqueta, texto de ayuda y error.
 *
 * Aporta al control los tres atributos de accesibilidad que exige la tarea:
 *  - `id` estable para asociar el `<label>` (`htmlFor`);
 *  - `aria-describedby` con los ids del texto de ayuda y del error (solo los
 *    que existan);
 *  - `aria-invalid="true"` cuando hay error.
 *
 * `children` es una **función** (render prop) que recibe esos atributos y
 * devuelve el control; así funciona con `Input`, `Textarea`, `Select`,
 * `Checkbox` o con un `<input>` nativo:
 *
 * <FormField label="Correo electrónico" hint="Usa tu correo habitual" error={mensaje}>
 *   {(field) => <Input {...field} value={valor} onChange={…} />}
 * </FormField>
 *
 * El error se comunica por `aria-describedby` (no se duplica con
 * `role="alert"`: el aviso global del formulario lo aporta la vista, p. ej.
 * `LoginView`).
 *
 * @param {Object} props
 * @param {string | import('react').ReactNode} props.label - Texto visible de la etiqueta
 *   (admite nodos JSX, p. ej. un chip junto al rótulo).
 * @param {(field: {id: string, 'aria-describedby'?: string, 'aria-invalid'?: 'true', required?: true}) => import('react').ReactNode}
 *   props.children - Función que renderiza el control con los atributos ya cableados.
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
