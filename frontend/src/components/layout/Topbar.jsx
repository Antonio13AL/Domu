import { useEffect, useRef } from "react";
import { Link, useLocation } from "react-router-dom";
import { useAuth } from "../../hooks/useAuth.jsx";
import { useMediaQuery } from "../../hooks/useMediaQuery.jsx";
import { selectSidebarOpen, selectViewTitle, useUiStore } from "../../stores/uiStore.js";
import BurgerMenuIcon from "../../assets/menu_burger.svg?react";
import styles from "./Topbar.module.css";

/**
 * Etiquetas de ruta para las migas de pan.
 *
 * @type {Record<string, string>}
 */
const ROUTE_LABELS = Object.freeze({
  "/": "Inicio",
  "/403": "Acceso denegado",
  "/profile": "Mi perfil",
});

/**
 * Etiquetas en español de los roles del enum del backend.
 *
 * @type {Record<string, string>}
 */
const ROLE_LABELS = Object.freeze({
  NEIGHBOR: "Vecino",
  PRESIDENT: "Presidente",
});

/**
 * Barra superior del área autenticada.
 *
 * @returns {JSX.Element} Cabecera fija con la barra superior.
 */
export default function Topbar() {
  const { user } = useAuth();
  const location = useLocation();

  const sidebarOpen = useUiStore(selectSidebarOpen);
  const viewTitle = useUiStore(selectViewTitle);
  const openSidebar = useUiStore((state) => state.openSidebar);
  const closeSidebar = useUiStore((state) => state.closeSidebar);

  const isDesktop = useMediaQuery("(min-width: 1024px)");
  const toggleRef = useRef(null);
  const wasOpenRef = useRef(sidebarOpen);

  // Devuelve el foco al botón del menú cuando el cajón se cierra.
  useEffect(() => {
    const wasOpen = wasOpenRef.current;
    wasOpenRef.current = sidebarOpen;
    if (wasOpen && !sidebarOpen) toggleRef.current?.focus();
  }, [sidebarOpen]);

  const displayName = user?.name?.trim() || user?.email || "Usuario";
  const nameWords = displayName.split(/\s+/).filter(Boolean);
  const initials = nameWords
    .slice(0, 2)
    .map((word) => word.charAt(0))
    .join("")
    .toUpperCase();
  const roleLabel = user?.role ? (ROLE_LABELS[user.role] ?? null) : null;

  // Título de la vista: lo publica `useDocumentTitle` al montar la vista; si aún no hay (ruta estática), se usa la etiqueta conocida de la ruta.
  const title = viewTitle || ROUTE_LABELS[location.pathname] || "Inicio";

  function handleToggle() {
    if (sidebarOpen) closeSidebar();
    else openSidebar();
  }

  return (
    <header className={styles.topbar}>
      <div className={styles["topbar__inner"]}>
        <div className={styles["topbar__start"]}>
          {isDesktop ? null : (
            <button
              ref={toggleRef}
              type="button"
              className={styles["menu-toggle"]}
              aria-expanded={sidebarOpen}
              aria-controls="app-sidebar"
              aria-label={
                sidebarOpen
                  ? "Cerrar menú de navegación"
                  : "Abrir menú de navegación"
              }
              onClick={handleToggle}
            >
              <BurgerMenuIcon />
            </button>
          )}

          {/* Solo el título de la vista (sin migas de pan). */}
          <span className={styles["view-title"]} aria-current="page">
            {title}
          </span>
        </div>

        <div className={styles["topbar__end"]}>
          <Link className={styles["profile-link"]} to="/profile">
                            {/* Sin `aria-label`: la regla `label-content-name-mismatch` de axe exige que el nombre accesible contenga el texto visible Y la inicial del avatar (que es `aria-hidden` para AT pero visible); el nombre se compone del propio contenido (iniciales + nombre + rol). */}
            <span className={styles.user}>
              <span className={styles["user__avatar"]} aria-hidden="true">
                {initials}
              </span>
              <span className={styles["user__meta"]}>
                <span className={styles["user__name"]}>{displayName}</span>
                {roleLabel ? (
                  <span className={styles["user__role"]}>{roleLabel}</span>
                ) : null}
              </span>
            </span>
          </Link>
        </div>
      </div>
    </header>
  );
}
