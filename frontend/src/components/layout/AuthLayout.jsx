import { Outlet, useLocation } from "react-router-dom";
import Footer from "./Footer.jsx";
import SkipLink from "./SkipLink.jsx";
import ConciergeIcon from "../../assets/concierge.svg?react";
import QrIcon from "../../assets/qr.svg?react";
import MeetingsIcon from "../../assets/meetings.svg?react";
import ListIcon from "../../assets/list.svg?react";
import LockIcon from "../../assets/lock.svg?react";
import styles from "./AuthLayout.module.css";

/**
 * Armazón de las pantallas de acceso.
 *
 * Estructura de landmarks: `SkipLink` (primer elemento enfocable),
 * `<header>` con la marca, `<main id="main-content">` con la tarjeta de dos
 * columnas —izquierda: la vista vía `<Outlet />`; derecha: el panel
 * lateral— y `<footer>`.
 *
 * @param {Object} [props]
 * @param {import('react').ReactNode} [props.children] - Contenido alternativo al `Outlet`.
 * @param {{to: string, label: string}} [props.backLink] - Enlace de vuelta opcional.
 * @returns {JSX.Element} Estructura completa de las pantallas de acceso.
 */
export default function AuthLayout({ children, backLink }) {
  const { pathname } = useLocation();
  const isRegister = pathname.startsWith("/register");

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
                {isRegister
                  ? "Alta segura en 3 pasos"
                  : "Tu comunidad, conectada y transparente"}
              </h2>
              {isRegister ? (
                <>
                  <p className={styles.intro}>
                    Tu administración revisa cada alta para que solo los
                    residentes autorizados accedan a la información de la
                    finca.
                  </p>

                  <ol className={styles.steps}>
                    <li className={styles.step}>
                      <h3 className={styles.step__title}>
                        Valida tu código de finca
                      </h3>
                      <p className={styles.step__text}>
                        Introduce la clave alfanumérica única emitida por tu
                        administrador para identificar tu edificio.
                      </p>
                    </li>
                    <li className={styles.step}>
                      <h3 className={styles.step__title}>
                        Vincula tu vivienda
                      </h3>
                      <p className={styles.step__text}>
                        Asocia tu portal, planta y puerta para participar en
                        las juntas y votaciones de tu comunidad.
                      </p>
                    </li>
                    <li className={styles.step}>
                      <h3 className={styles.step__title}>
                        Accede a reservas, juntas e incidencias
                      </h3>
                      <p className={styles.step__text}>
                        Gestiona zonas comunes, consulta las actas convocadas
                        y reporta incidencias desde un solo panel.
                      </p>
                    </li>
                  </ol>

                  <div className={styles.card}>
                    <span className={styles.card__icon} aria-hidden="true">
                      <ConciergeIcon />
                    </span>
                    <div>
                      <h3 className={styles.card__title}>
                        ¿No encuentras tu código?
                      </h3>
                      <p className={styles.card__text}>
                        Si no dispones de tu invitación, solicítala a la
                        administración de tu finca para verificar tu
                        titularidad.
                      </p>
                    </div>
                  </div>
                </>
              ) : (
              <ul className={styles["trust-list"]}>
                <li className={styles["trust-item"]}>
                  <span className={styles["trust-item__icon"]}>
                    <QrIcon />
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
                    <MeetingsIcon />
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
                    <ListIcon />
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
              <LockIcon />
              Conexión cifrada
            </p>
          </aside>
        </div>
      </main>

      <Footer backLink={backLink} />
    </div>
  );
}
