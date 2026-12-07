import { useRef } from "react";
import { NavLink } from "react-router-dom";
import { useFocusTrap } from "../../hooks/useFocusTrap.js";
import { useUiStore } from "../../stores/uiStore.js";
import styles from "./Sidebar.module.css";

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
    icon: (
      <svg
        xmlns="http://www.w3.org/2000/svg"
        width="20"
        height="20"
        viewBox="0 0 24 24"
        fill="currentColor"
        aria-hidden="true"
        focusable="false"
      >
        <path d="M6,19H9V13h6v6h3V10L12,5.5L6,10v9ZM4,21V9l8-6l8,6V21H13V15H11v6H4Zm8-8.75Z" />
      </svg>
    ),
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
  const asideRef = useRef(null);

  useFocusTrap(open, {
    containerRef: asideRef,
    onDismiss: closeSidebar,
  });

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
            src="/domu-icon.png"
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

        <nav
          className={styles.nav}
          aria-label="Navegación principal"
        >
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
