import { useRef } from "react";
import { NavLink, useNavigate } from "react-router-dom";
import { useAuth } from "../../hooks/useAuth.jsx";
import { useFocusTrap } from "../../hooks/useFocusTrap.js";
import { useUiStore } from "../../stores/uiStore.js";
import styles from "./Sidebar.module.css";

import HomeIcon from "../../assets/home.svg?react";
import IssuesIcon from "../../assets/issues.svg?react";
import MeetingsIcon from "../../assets/meetings.svg?react";
import VotesIcon from "../../assets/vote.svg?react";
import BookingsIcon from "../../assets/calendar.svg?react";
import LogoutIcon from "../../assets/logout.svg?react";

/**
 * Destinos del panel lateral.
 *
 * Solo se listan rutas que existen hoy en el árbol de `App.jsx`: el mapa
 * de rutas se irá completando aquí a medida que cada vista se implemente, de
 * modo que ningún enlace lleve a una dirección sin vista.
 *
 * @type {readonly {to: string, label: string, icon: JSX.Element, end?: boolean}[]}
 */
const NAV_ITEMS = Object.freeze([
  {
    to: "/",
    label: "Inicio",
    end: true,
    icon: <HomeIcon />,
  },
  {
    to: "/issues",
    label: "Incidencias",
    end: true,
    icon: <IssuesIcon />,
  },
  {
    to: "/bookings",
    label: "Reservas",
    end: true,
    icon: <BookingsIcon />,
  },
  {
    to: "/meetings",
    label: "Juntas",
    end: true,
    icon: <MeetingsIcon />,
  },
  {
    to: "/votes",
    label: "Votaciones",
    end: true,
    icon: <VotesIcon />,
  },
]);

/**
 * Panel lateral de navegación del área autenticada.
 *
 * En escritorio (≥ 1024 px) queda fijo a la izquierda con `--sidebar-width`;
 * por debajo se comporta como cajón deslizante controlado por `open` y `closeSidebar()`.
 *
 * Los enlaces son `NavLink`: React Router marca `aria-current="page"` en el
 * destino activo y el CSS usa ese atributo para el resaltado (sin clases
 * condicionales).
 *
 * @param {Object} [props]
 * @param {boolean} [props.open=false] - Estado del cajón en móvil.
 * @returns {JSX.Element} Velo (solo si está abierto) + panel lateral.
 */
export default function Sidebar({ open = false }) {
  const closeSidebar = useUiStore((state) => state.closeSidebar);
  const { logout } = useAuth();
  const navigate = useNavigate();
  const asideRef = useRef(null);

  useFocusTrap(open, {
    containerRef: asideRef,
    onDismiss: closeSidebar,
  });

  /** Cierra el cajón, cierra la sesión y vuelve al acceso. */
  function handleLogout() {
    closeSidebar();
    logout();
    navigate('/login', { replace: true });
  }

  return (
    <>
      <aside
        className={styles.sidebar}
        id="app-sidebar"
        aria-label="Panel lateral"
        ref={asideRef}
        data-open={open ? "true" : "false"}
      >
        <div className={styles.brand}>
          <img
            className={styles["brand__logo"]}
            src="/domu-logo.svg"
            alt=""
            width="32"
            height="32"
            aria-hidden="true"
          />
          <span className={styles["brand__text"]}>
            <span className={styles["brand__name"]}>Domu</span>
            <span className={styles["brand__tag"]}>
              Tu comunidad en un clic
            </span>
          </span>
        </div>

        <nav className={styles.nav} aria-label="Navegación principal">
          <ul className={styles["nav__list"]}>
            {NAV_ITEMS.map((item) => (
              <li key={item.to} className={styles["nav__item"]}>
                <NavLink
                  className={styles["nav__link"]}
                  end={item.end}
                  to={item.to}
                  onClick={closeSidebar}
                >
                  <span className={styles["nav__icon"]} aria-hidden="true">
                    {item.icon}
                  </span>
                  <span>{item.label}</span>
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>

        <button
          type="button"
          className={styles.logout}
          aria-label="Cerrar sesión"
          onClick={handleLogout}
        >
          <LogoutIcon />
          <span className={styles["logout__label"]}>Cerrar sesión</span>
        </button>
      </aside>

      {open ? (
        <button
          type="button"
          className={styles.overlay}
          aria-label="Cerrar menú lateral"
          onClick={closeSidebar}
        />
      ) : null}
    </>
  );
}
