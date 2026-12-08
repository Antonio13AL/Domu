import { getRoleLabel } from "../../../utils/formatters.js";
import styles from "./Welcome.module.css";

/**
 * Bloque de bienvenida del panel.
 *
 * Encabezado de la vista: etiqueta de rol (`formatters.getRoleLabel`),
 * saludo con el nombre de la sesión, nombre de la comunidad activa
 * (cuando la hay) y texto de entrada. Aporta el único `h1` de la
 * vista (con id estable `dashboard-title`, referenciado por el
 * `aria-labelledby` de la sección).
 *
 * @param {Object} [props]
 * @param {string} [props.name] - Nombre del usuario de la sesión.
 * @param {'NEIGHBOR'|'PRESIDENT'|string|null} [props.userRole] - Rol de la
 *   sesión (se llama `userRole` y no `role` para no colisionar con el
 *   atributo ARIA `role` que `jsx-a11y/aria-role` valida en el JSX).
 * @param {string|null} [props.communityName] - Nombre de la comunidad
 *   activa; sin nombre no se pinta la línea (nunca se muestra vacía).
 * @returns {JSX.Element} Sección de bienvenida con el `h1` de la vista.
 */
export default function Welcome({ name, userRole, communityName = null }) {
  const greeting = name ? `Hola, ${name}` : "Hola";
  const roleLabel = getRoleLabel(userRole);

  return (
    <section className={styles.welcome} aria-labelledby="dashboard-title">
      {roleLabel ? <p className={styles.eyebrow}>{roleLabel}</p> : null}
      <h1 id="dashboard-title" className={styles.title}>
        {greeting}
      </h1>
      {communityName ? (
        <p className={styles.community}>{communityName}</p>
      ) : null}
      <p className={styles.lead}>
        Aquí encontrarás el resumen de tu comunidad: incidencias, reuniones y
        reservas en un solo lugar.
      </p>
    </section>
  );
}
