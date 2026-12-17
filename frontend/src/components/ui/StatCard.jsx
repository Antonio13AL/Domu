import styles from "./StatCard.module.css";
import TrendUpIcon from "../../assets/trend_up.svg?react";
import TrendDownIcon from "../../assets/trend_down.svg?react";
import TrendFlatIcon from "../../assets/trend_flat.svg?react";
/**
 * Iconos de tendencia (decorativos: el texto de `trendLabel` nombra la tendencia).
 *
 * @type {Record<string, JSX.Element>}
 */
const TREND_ICONS = Object.freeze({
  up: (
    <TrendUpIcon width={16} height={16} />
  ),
  down: (
    <TrendDownIcon width={16} height={16} />
  ),
  flat: (
    <TrendFlatIcon width={16} height={16} />
  ),
});
/**
 * Tarjeta de KPI del kit de UI: etiqueta, valor grande, tendencia y pie.
 *
 * @param {Object} props
 * @param {string} props.label - Nombre de la métrica ("Incidencias abiertas").
 * @param {string|number} props.value - Valor numérico o textual grande.
 * @param {string} [props.unit] - Unidad junto al valor ("unidades", "%").
 * @param {'up'|'down'|'flat'} [props.trend] - Dirección de la tendencia.
 * @param {string} [props.trendLabel] - Texto de la tendencia (obligatorio para mostrarla).
 * @param {string} [props.context] - Contexto visible bajo el valor ("en las últimas24 h").
 * @param {import('react').ReactNode} [props.icon] - Icono junto a la etiqueta (SVG decorativo de `src/assets/`; el texto nombra la métrica).
 * @param {import('react').ReactNode} [props.badge] - Insignia a la derecha de la etiqueta (p. ej. `<Badge variant="success">Confirmada</Badge>`).
 * @param {import('react').ReactNode} [props.children] - Contenido extra bajo el contexto (filas, franjas de datos, barras…).
 * @param {import('react').ReactNode} [props.footer] - Acciones al pie de la tarjeta (botones o enlaces con aspecto de botón).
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
