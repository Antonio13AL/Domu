import { useEffect, useRef } from "react";
import { Link, useLocation } from "react-router-dom";
import { useAuth } from "../../hooks/useAuth.jsx";
import { useMediaQuery } from "../../hooks/useMediaQuery.jsx";
import { selectSidebarOpen, useUiStore } from "../../stores/uiStore.js";
import BurgerMenuIcon from "../../assets/menu_burger.svg?react";
import styles from "./Topbar.module.css";

/**
 * Etiquetas de ruta para las migas de pan.
 * Solo rutas existentes en el árbol de `App.jsx`; las desconocidas usan la
 * propia dirección como etiqueta.
 * @type {Record<string, string>}
 */
const ROUTE_LABELS = Object.freeze({
  "/": "Inicio",
  "/403": "Acceso denegado",
  "/profile": "Mi perfil",
});

/**
 * Etiquetas en español de los roles del enum del backend.
 * @type {Record<string, string>}
 */
const ROLE_LABELS = Object.freeze({
  NEIGHBOR: "Vecino",
  PRESIDENT: "Presidente",
});

/**
 * Barra superior del área autenticada.
 *
 * Contenido (64 px, `--header-height`):
 *  - botón que alterna el cajón lateral (`aria-expanded` + `aria-controls`);
 *  - migas de pan con la ruta actual;
 *  - datos reales de la sesión (`authStore` vía `useAuth`): iniciales, nombre
 *    y rol —sin selector de roles simulado—;
 *  - enlace a «Mi perfil».
 *
 * El cierre de sesión vive en el `Sidebar` (parte inferior del panel).
 *
 * El botón del cajón solo se monta por debajo de 1024 px (`useMediaQuery`),
 * de modo que en escritorio no queda un control inútil. Al cerrarse el cajón
 * el foco vuelve a este botón.
 *
 * @returns {JSX.Element} Cabecera fija con la barra superior.
 */
export default function Topbar() {
  const { user } = useAuth();
  const location = useLocation();

  const sidebarOpen = useUiStore(selectSidebarOpen);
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

  // Migas: "Inicio" siempre; la ruta actual se añade cuando no es la raíz.
  const crumbs = [{ label: ROUTE_LABELS["/"], to: "/" }];
  if (location.pathname !== "/") {
    crumbs.push({
      label: ROUTE_LABELS[location.pathname] ?? location.pathname,
    });
  }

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

          <nav aria-label="Migas de pan" className={styles.breadcrumb}>
            <ol className={styles["breadcrumb__list"]}>
              {crumbs.map((crumb, index) => {
                const isCurrent = index === crumbs.length - 1;
                return (
                  <li key={crumb.label} className={styles["breadcrumb__item"]}>
                    {isCurrent ? (
                      <span
                        className={styles["breadcrumb__current"]}
                        aria-current="page"
                      >
                        {crumb.label}
                      </span>
                    ) : (
                      <Link
                        className={styles["breadcrumb__link"]}
                        to={crumb.to}
                      >
                        {crumb.label}
                      </Link>
                    )}
                  </li>
                );
              })}
            </ol>
          </nav>
        </div>

        <div className={styles["topbar__end"]}>
          <Link
            className={styles["profile-link"]}
            to="/profile"
            aria-label="Mi perfil"
          >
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
