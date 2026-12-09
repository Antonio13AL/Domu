import styles from "./StatCard.module.css";
/**
 * Iconos de tendencia (decorativos: el texto de `trendLabel` nombra el
 * sentido). Flechas y guía en SVG local.
 * @type {Record<string, JSX.Element>}
 */
const TREND_ICONS = Object.freeze({
  up: (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
      focusable="false"
    >
      <path d="M11,20V7.82l-5.6,5.6L4,12l8-8l8,8l-1.4,1.42L13,7.82V20H11Z" />
    </svg>
  ),
  down: (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
      focusable="false"
    >
      <path d="M11,4V16.18l-5.6-5.6L4,12l8,8l8-8l-1.4-1.43L13,16.18V4H11Z" />
    </svg>
  ),
  flat: (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
      focusable="false"
    >
      <path d="M5 12h14" />
    </svg>
  ),
});
/**
 * Tarjeta de KPI del kit de UI.
 *
 * Muestra etiqueta, valor grande (con unidad opcional), indicador de
 * tendencia y contexto accesible. La tendencia nunca se comunica solo por
 * color ni solo por icono: `trendLabel` aporta el texto (p. ej.
 * "+12 % vs. mes anterior"); sin él, la fila no se renderiza.
 *
 * @param {Object} props
 * @param {string} props.label - Nombre de la métrica ("Incidencias abiertas").
 * @param {string|number} props.value - Valor numérico o textual grande.
 * @param {string} [props.unit] - Unidad junto al valor ("unidades", "%").
 * @param {'up'|'down'|'flat'} [props.trend] - Dirección de la tendencia.
 * @param {string} [props.trendLabel] - Texto de la tendencia (obligatorio para mostrarla).
 * @param {string} [props.context] - Contexto visible bajo el valor ("en las últimas 24 h").
 * @param {import('react').ReactNode} [props.icon] - Icono junto a la
 *   etiqueta (SVG decorativo de `src/assets/`; el texto nombra la métrica).
 * @param {import('react').ReactNode} [props.badge] - Insignia a la derecha
 *   de la etiqueta (p. ej. `<Badge variant="success">Confirmada</Badge>`).
 * @param {import('react').ReactNode} [props.children] - Contenido extra
 *   bajo el contexto (filas, franjas de datos, barras…).
 * @param {import('react').ReactNode} [props.footer] - Acciones al pie de
 *   la tarjeta (botones o enlaces con aspecto de botón).
 * @param {string} [props.className] - Clase adicional para maquetación.
 * @returns {JSX.Element} Tarjeta de KPI accesible.
 */
export default function StatCard({
  label,
  value,
  unit,
  trend,
  trendLabel,
  context,
  icon,
  badge,
  children,
  footer,
  className,
}) {
  const classes = [styles.card, className].filter(Boolean).join(" ");
  const trendClasses = [styles.trend, trend ? styles[`trend-${trend}`] : null]
    .filter(Boolean)
    .join(" ");
  const showTrend = Boolean(trend && trendLabel);
  return (
    <article className={classes}>
      <div className={styles.head}>
        <div className={styles.labelRow}>
          {icon}
          <span className={styles.label}>{label}</span>
        </div>
        {badge}
      </div>
      <p className={styles.value}>
        {value}
        {unit ? <span className={styles.unit}>{unit}</span> : null}
      </p>
      {showTrend ? (
        <p className={trendClasses}>
          <span className={styles["trend__icon"]}>{TREND_ICONS[trend]}</span>
          <span>{trendLabel}</span>
        </p>
      ) : null}
      {context ? <p className={styles.context}>{context}</p> : null}
      {children ? <div className={styles.extra}>{children}</div> : null}
      {footer ? <div className={styles.footer}>{footer}</div> : null}
    </article>
  );
}
