import styles from "./StepHead.module.css";

/**
 * Cabecera numerada de un bloque del formulario de reserva.
 *
 * Réplica de los encabezados de `examples/reservaeditar.html`: número en
 * círculo azul, título, subtítulo y un elemento a la derecha (metadato
 * monoespaciado o una acción). La comparten los bloques 1–3 para que cada
 * sección no repita la misma maquetación.
 *
 * @param {Object} props
 * @param {number|string} props.step - Número del bloque (1, 2, 3…).
 * @param {string} props.id - Identificador del `h2` (para `aria-labelledby`).
 * @param {string} props.title - Título del bloque.
 * @param {string} props.subtitle - Subtítulo descriptivo.
 * @param {string} [props.meta] - Metadato a la derecha (si no hay acción).
 * @param {import('react').ReactNode} [props.action] - Acción a la derecha;
 *   sustituye al metadato cuando está presente.
 * @returns {JSX.Element} Cabecera del bloque.
 */
export default function StepHead({ step, id, title, subtitle, meta, action }) {
  return (
    <div className={styles.head}>
      <div className={styles.titleRow}>
        <span className={styles.number} aria-hidden="true">
          {step}
        </span>
        <div className={styles.text}>
          <h2 id={id} className={styles.title}>
            {title}
          </h2>
          <p className={styles.subtitle}>{subtitle}</p>
        </div>
      </div>
      {action ?? (meta ? <span className={styles.meta}>{meta}</span> : null)}
    </div>
  );
}
