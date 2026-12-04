import styles from "./Alert.module.css";

/**
 * Iconos SVG de cada variante (decorativos: el texto ya nombra el
 * estado). Se emiten como `aria-hidden`.
 * @type {Record<string, JSX.Element>}
 */
const VARIANT_ICONS = Object.freeze({
  success: (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
      focusable="false"
    >
      <path d="M10.6,16.6l7.05-7.05l-1.4-1.4L10.6,13.8L7.75,10.95l-1.4,1.4L10.6,16.6ZM12,22q-2.07,0-3.9-0.79q-1.82-0.79-3.17-2.14Q3.58,17.73 2.79,15.9T2,12Q2,9.92 2.79,8.1Q3.58,6.27 4.93,4.93Q6.28,3.57 8.1,2.79Q9.93,2 12,2t3.9,0.79t3.17,2.14q1.35,1.35 2.14,3.17Q22,9.92 22,12t-0.79,3.9t-2.14,3.17q-1.35,1.35-3.17,2.14T12,22Zm0-2q3.35,0 5.68-2.32T20,12T17.68,6.32T12,4T6.33,6.32T4,12t2.33,5.68T12,20Zm0-8Z" />
    </svg>
  ),
  danger: (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
      focusable="false"
    >
      <path d="M8.4,17L12,13.4L15.6,17L17,15.6L13.4,12L17,8.4L15.6,7L12,10.6L8.4,7L7,8.4L10.6,12L7,15.6L8.4,17ZM12,22q-2.07,0-3.9-0.79q-1.82-0.79-3.17-2.14Q3.58,17.73 2.79,15.9T2,12Q2,9.92 2.79,8.1Q3.58,6.27 4.93,4.93Q6.28,3.57 8.1,2.79Q9.93,2 12,2t3.9,0.79t3.17,2.14q1.35,1.35 2.14,3.17Q22,9.92 22,12t-0.79,3.9t-2.14,3.17q-1.35,1.35-3.17,2.14T12,22Zm0-2q3.35,0 5.68-2.32T20,12T17.68,6.32T12,4T6.33,6.32T4,12t2.33,5.68T12,20Zm0-8Z" />
    </svg>
  ),
  warning: (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
      focusable="false"
    >
      <path d="M1,21L12,2L23,21H1Zm3.45-2h15.1L12,6L4.45,19Zm8.26-1.29Q13,17.43 13,17t-0.29-0.71T12,16t-0.71,0.29T11,17t0.29,0.71T12,18t0.71-0.29ZM11,15h2V10H11v5Zm1-2.5Z" />
    </svg>
  ),
  info: (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
      focusable="false"
    >
      <path d="M11,17h2V11H11v6Zm1.71-8.29Q13,8.42 13,8q0-0.43-0.29-0.71T12,7T11.29,7.29T11,8q0,0.42 0.29,0.71T12,9t0.71-0.29ZM12,22q-2.07,0-3.9-0.79q-1.82-0.79-3.17-2.14Q3.58,17.73 2.79,15.9T2,12Q2,9.92 2.79,8.1Q3.58,6.27 4.93,4.93Q6.28,3.57 8.1,2.79Q9.93,2 12,2t3.9,0.79t3.17,2.14q1.35,1.35 2.14,3.17Q22,9.92 22,12t-0.79,3.9t-2.14,3.17q-1.35,1.35-3.17,2.14T12,22Zm0-2q3.35,0 5.68-2.32T20,12T17.68,6.32T12,4T6.33,6.32T4,12t2.33,5.68T12,20Zm0-8Z" />
    </svg>
  ),
});

/** Alias admitidos: `error` se resuelve como `danger` (misma semántica). */
const VARIANT_ALIASES = Object.freeze({ error: "danger" });

/**
 * Aviso en línea del kit de UI.
 *
 * Rol según variante: `danger` -> `role="alert"` (anuncio inmediato) y el
 * resto -> `role="status"` (polito); se puede forzar con `role`. El estado
 * nunca se comunica solo por color: lleva icono SVG y texto.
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
