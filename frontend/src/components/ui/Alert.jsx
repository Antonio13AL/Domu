import styles from "./Alert.module.css";
import SuccessIcon from "../../assets/success.svg?react";
import ErrorIcon from "../../assets/error.svg?react";
import WarningIcon from "../../assets/warning.svg?react";
import InfoIcon from "../../assets/info.svg?react";

/**
 * Iconos SVG de cada variante (decorativos: el texto ya nombra la variante).
 *
 * @type {Record<string, JSX.Element>}
 */
const VARIANT_ICONS = Object.freeze({
  success: (
    <SuccessIcon width={20} height={20} />
  ),
  danger: (
    <ErrorIcon width={20} height={20} />
  ),
  warning: (
    <WarningIcon width={20} height={20} />
  ),
  info: (
    <InfoIcon width={20} height={20} />
  ),
});

/** Alias admitidos: `error` se resuelve como `danger` (misma semántica). */
const VARIANT_ALIASES = Object.freeze({ error: "danger" });

/**
 * Aviso en línea del kit de UI.
 *
 * @param {Object} props
 * @param {'success'|'danger'|'warning'|'info'} [props.variant='info'] - Variante semántica (`error` se acepta como alias de `danger`).
 * @param {import('react').ReactNode} [props.title] - Frase introductoria en negrita.
 * @param {'alert'|'status'|'none'} [props.role] - Fuerza el rol ARIA (por defecto, según la variante).
 * @param {string} [props.className] - Clase adicional para maquetación.
 * @param {import('react').ReactNode} props.children - Mensaje del aviso.
 * @returns {JSX.Element} Aviso accesible.
 */
export default function Alert({
  variant = "info",
  title,
  role,
  className,
  children,
}) {
  const resolvedVariant = VARIANT_ALIASES[variant] ?? variant;
  const resolvedRole = role ?? (resolvedVariant === "danger" ? "alert" : "status");
  const classes = [styles.alert, styles[`variant-${resolvedVariant}`], className]
    .filter(Boolean)
    .join(" ");

  return (
    <div
      className={classes}
      role={resolvedRole === "none" ? undefined : resolvedRole}
    >
      <span className={styles.icon}>
        {VARIANT_ICONS[resolvedVariant] ?? VARIANT_ICONS.info}
      </span>
      <div className={styles.content}>
        {title ? <p className={styles.title}>{title}</p> : null}
        <div className={styles.message}>{children}</div>
      </div>
    </div>
  );
}
