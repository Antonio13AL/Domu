import styles from './Skeleton.module.css';

/**
 * Esqueleto de carga del kit de UI.
 *
 * Bloque de dimensiones estables que evita saltos de maquetación (CLS)
 * mientras la vista carga datos. La animación de pulso se desactiva bajo
 * `prefers-reduced-motion` (regla global de `index.css` + media query
 * propia de este módulo).
 *
 * Decorativo por diseño: lleva `aria-hidden="true"` y **no** anuncia nada;
 * la vista que lo muestra debe envolver la región con `role="status"` y un
 * texto `sr-only` («Cargando…»), patrón que se unifica en `F1.7c`.
 *
 * @param {Object} [props]
 * @param {'text'|'circle'|'rect'} [props.variant='text'] - Forma del
 *   esqueleto: línea de texto (por defecto), círculo (avatar) o rectángulo
 *   (imagen/bloque).
 * @param {string|number} [props.width] - Ancho CSS (ej. `'12rem'`, `240`);
 *   se aplica a la pila completa cuando hay varias líneas.
 * @param {string|number} [props.height] - Alto CSS; con `lines > 1` se
 *   aplica a cada línea.
 * @param {number} [props.lines=1] - Nº de líneas apiladas (solo `text`;
 *   la última se acorta al 60 % como fin de párrafo).
 * @param {string} [props.className] - Clase adicional para maquetación.
 * @param {Object} [props.style] - Estilos en línea adicionales (los
 *   valores dinámicos de dimensionado son la excepción permitida a la
 *   regla de no usar estilos en línea).
 * @returns {JSX.Element} Esqueleto decorativo.
 */
export default function Skeleton({
  variant = 'text',
  width,
  height,
  lines = 1,
  className,
  style,
}) {
  const barClasses = [styles.skeleton, styles[`variant-${variant}`]]
    .filter(Boolean)
    .join(' ');
  const lineCount = Math.max(1, Math.floor(Number(lines) || 1));
  const isStack = variant === 'text' && lineCount > 1;

  if (isStack) {
    return (
      <span
        className={[styles.stack, className].filter(Boolean).join(' ')}
        style={{ width, ...style }}
        aria-hidden="true"
      >
        {Array.from({ length: lineCount }, (_, index) => (
          <span
            key={index}
            className={
              index === lineCount - 1
                ? `${barClasses} ${styles['line-short']}`
                : barClasses
            }
            style={{ height }}
          />
        ))}
      </span>
    );
  }

  return (
    <span
      className={[barClasses, className].filter(Boolean).join(' ')}
      style={{ width, height, ...style }}
      aria-hidden="true"
    />
  );
}
