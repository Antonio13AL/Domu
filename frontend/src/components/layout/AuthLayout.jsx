import { Link, Outlet } from "react-router-dom";
import SkipLink from "./SkipLink.jsx";
import styles from "./AuthLayout.module.css";

/**
 * Armazón de las pantallas de acceso.
 *
 * Estructura de landmarks: `SkipLink` (primer elemento enfocable),
 * `<header>` con la marca, `<main id="main-content">` con la tarjeta de dos
 * columnas —izquierda: la vista vía `<Outlet />`; derecha: el panel
 * lateral— y `<footer>`.
 *
 * Panel lateral opcional: por defecto muestra el bloque de confianza
 * (titular + lista de tres ventajas); una ruta puede inyectar el suyo con
 * `asideTitle` + `aside` (p. ej. el registro con su guía en tres pasos)
 * sin que la vista lleve su propio cromado. El titular sigue siendo el
 * `h2` asociado al `aside` mediante `aria-labelledby`.
 *
 * @param {Object} [props]
 * @param {import('react').ReactNode} [props.children] - Contenido alternativo al `Outlet`.
 * @param {{to: string, label: string}} [props.backLink] - Enlace de vuelta opcional.
 * @param {string} [props.asideTitle] - Titular del panel lateral (por defecto, el de confianza).
 * @param {import('react').ReactNode} [props.aside] - Contenido del panel lateral bajo el
 *   titular (por defecto, la lista de confianza).
 * @returns {JSX.Element} Estructura completa de las pantallas de acceso.
 */
export default function AuthLayout({ children, backLink, asideTitle, aside }) {
  return (
    <div className={styles["auth-shell"]}>
      <SkipLink />

      <header className={styles["auth-header"]}>
        <div className={styles["auth-header__inner"]}>
          <div className={styles.brand}>
            <img src="/domu-logo.svg" alt="Logo de Domu" width="48px" />
            <span className={styles.brand__divider} aria-hidden="true" />
            <span className={styles.brand__tag}>Domu · Private Ops</span>
          </div>
          <p className={styles["status-pill"]}>
            <span className={styles["status-dot"]} aria-hidden="true" />
            Portal Residencial Activo
          </p>
        </div>
      </header>

      <main id="main-content" tabIndex={-1} className={styles["auth-main"]}>
        <div className={styles["auth-card"]}>
          <div className={styles["auth-card__form"]}>
            {children ?? <Outlet />}
          </div>

          <aside
            className={styles["auth-aside"]}
            aria-labelledby="auth-aside-title"
          >
            <div>
              <h2 id="auth-aside-title" className={styles["auth-aside__title"]}>
                {asideTitle ?? "Tu comunidad, conectada y transparente"}
              </h2>
              {aside ?? (
              <ul className={styles["trust-list"]}>
                <li className={styles["trust-item"]}>
                  <span className={styles["trust-item__icon"]}>
                    <svg
                      xmlns="http://www.w3.org/2000/svg"
                      width="20"
                      height="20"
                      viewBox="0 0 24 24"
                      fill="currentColor"
                      aria-hidden="true"
                      focusable="false"
                    >
                      <path d="M3,11V3h8v8H3ZM5,9H9V5H5V9ZM3,21V13h8v8H3Zm2-2H9V15H5v4Zm8-8V3h8v8H13Zm2-2h4V5H15V9Zm4,12V19h2v2H19Zm-6-6V13h2v2H13Zm2,2V15h2v2H15Zm-2,2V17h2v2H13Zm2,2V19h2v2H15Zm2-2V17h2v2H17Zm0-4V13h2v2H17Zm2,2V15h2v2H19Z" />
                    </svg>
                  </span>
                  <div>
                    <h3 className={styles["trust-item__title"]}>
                      Reservas y Pase Digital QR
                    </h3>
                    <p className={styles["trust-item__text"]}>
                      Gestiona pistas, salas comunes y accesos de invitados al
                      instante.
                    </p>
                  </div>
                </li>
                <li className={styles["trust-item"]}>
                  <span className={styles["trust-item__icon"]}>
                    <svg
                      xmlns="http://www.w3.org/2000/svg"
                      width="20"
                      height="20"
                      viewBox="0 0 24 24"
                      fill="currentColor"
                      aria-hidden="true"
                      focusable="false"
                    >
                      <path d="M4,20q-0.82,0-1.41-0.59T2,18V6Q2,5.18 2.59,4.59T4,4H20q0.83,0 1.41,0.59Q22,5.18 22,6V18q0,0.82-0.59,1.41T20,20H4Zm0-2H20V8H4V18Zm6.95-1.45L7.4,13l1.45-1.45l2.1,2.1l4.2-4.2L16.6,10.9l-5.65,5.65ZM4,18V6V18Z" />
                    </svg>
                  </span>
                  <div>
                    <h3 className={styles["trust-item__title"]}>
                      Juntas y Votaciones con Firma digital
                    </h3>
                    <p className={styles["trust-item__text"]}>
                      Participa y firma actas con plena validez jurídica desde
                      cualquier lugar.
                    </p>
                  </div>
                </li>
                <li className={styles["trust-item"]}>
                  <span className={styles["trust-item__icon"]}>
                    <svg
                      xmlns="http://www.w3.org/2000/svg"
                      width="20"
                      height="20"
                      viewBox="0 0 24 24"
                      fill="currentColor"
                      aria-hidden="true"
                      focusable="false"
                    >
                      <path d="M3,18V16H9v2H3Zm0-5V11H15v2H3ZM3,8V6H21V8H3Z" />
                    </svg>
                  </span>
                  <div>
                    <h3 className={styles["trust-item__title"]}>
                      Incidencias con Trazabilidad 24h
                    </h3>
                    <p className={styles["trust-item__text"]}>
                      Seguimiento en tiempo real de avisos, proveedores y
                      mantenimiento.
                    </p>
                  </div>
                </li>
              </ul>
              )}
            </div>

            <p className={styles.seal}>
              <svg
                xmlns="http://www.w3.org/2000/svg"
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="currentColor"
                aria-hidden="true"
                focusable="false"
              >
                <path d="M6,22q-0.82,0-1.41-0.59T4,20V10Q4,9.17 4.59,8.59T6,8H7V6Q7,3.92 8.46,2.46T12,1t3.54,1.46T17,6V8h1q0.82,0 1.41,0.59T20,10V20q0,0.82-0.59,1.41T18,22H6Zm0-2H18V10H6V20Zm7.41-3.59Q14,15.83 14,15t-0.59-1.41T12,13t-1.41,0.59Q10,14.18 10,15t0.59,1.41T12,17t1.41-0.59ZM9,8h6V6q0-1.25-0.88-2.13T12,3T9.88,3.88T9,6V8ZM6,20V10V20Z" />
              </svg>
              Conexión cifrada
            </p>
          </aside>
        </div>
      </main>

      <footer className={styles["auth-footer"]}>
        <div className={styles["auth-footer__inner"]}>
          <p className={styles["auth-footer__text"]}>
            © {new Date().getFullYear()} Domu. Todos los derechos reservados.
          </p>
          {backLink ? (
            <Link className={styles["auth-footer__link"]} to={backLink.to}>
              {backLink.label}
            </Link>
          ) : null}
        </div>
      </footer>
    </div>
  );
}
