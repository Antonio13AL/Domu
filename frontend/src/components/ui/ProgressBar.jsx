import styles from "./ProgressBar.module.css";

/**
 * Barra de progreso del kit de UI.
 *
 * Muestra uno o varios segmentos apilados (p. ej. a favor / en contra
 * en una votación, o un porcentaje de objetivo). El estado nunca se
 * comunica solo por color: la barra lleva `role="progressbar"` con
 * `aria-valuenow` y, cuando se pasa `label`, un nombre accesible.
 *
 * Los valores se recortan al rango 0–100 y no necesitan sumar 100
 * (el resto de la pista queda libre).
 *
 * @param {Object} props
 * @param {number} [props.value] - Porcentaje del segmento único (0–100).
 *   Se ignora si se pasa `segments`.
 * @param {Array<{value: number, variant?: 'primary'|'success'|'danger'}>}
 *   [props.segments] - Segmentos apilados en orden (para barras
 *   comparativas: votos a favor/en contra, reparto por estados…).
 * @param {string} [props.label] - Nombre accesible de la barra
 *   (`aria-label`), p. ej. «Fondo de reserva: 82% del objetivo».
 * @param {'primary'|'success'|'danger'} [props.variant='primary'] - Color
 *   del segmento único (o de los segmentos sin `variant` propia).
 * @param {string} [props.className] - Clase adicional para maquetación.
 * @returns {JSX.Element} Barra de progreso accesible.
 */
export default function ProgressBar({
  value,
  segments,
  label,
  variant = "primary",
  className,
}) {
  const list = (segments ?? [{ value, variant }]).map((segment) => ({
    value: Math.max(0, Math.min(100, Number(segment.value) || 0)),
    variant: segment.variant ?? variant,
  }));
  const classes = [styles.track, className].filter(Boolean).join(" ");
  return (
    <div
      className={classes}
      role="progressbar"
      aria-valuenow={list[0]?.value ?? 0}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-label={label}
    >
      {list.map((segment, index) => (
        <span
          key={`${segment.variant}-${index}`}
          className={`${styles.fill} ${styles[`fill-${segment.variant}`] ?? ""}`}
          style={{ width: `${segment.value}%` }}
        />
      ))}
    </div>
  );
}
