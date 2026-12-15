import { useEffect, useRef } from "react";
import { Outlet, useLocation, useNavigationType } from "react-router-dom";
import { useAuth } from "../../hooks/useAuth.jsx";
import { useMediaQuery } from "../../hooks/useMediaQuery.jsx";
import { selectSidebarOpen, useUiStore } from "../../stores/uiStore.js";
import Sidebar from "./Sidebar.jsx";
import SkipLink from "./SkipLink.jsx";
import Topbar from "./Topbar.jsx";
import Footer from "./Footer.jsx";

/**
 * Posiciones de scroll por clave de historial.
 * @type {Map<string, number>}
 */
const scrollPositions = new Map();

/**
 * Armazón de la aplicación autenticada.
 *
 * Estructura de landmarks: `SkipLink` (primer elemento enfocable),
 * `Sidebar` (`<aside>` + `<nav>` de navegación), `Topbar` (`<header>`) y
 * `<main id="main-content">` como destino del salto, con `<Outlet />` para
 * la vista de la ruta.
 *
 * Restauración de scroll: al cambiar de ruta (`PUSH`/`REPLACE`) vuelve
 * al inicio y, en un `POP` (botón atrás/adelante), recupera la posición
 * guardada para esa entrada de historial. Las navegaciones que solo
 * cambian la búsqueda (p. ej. `?issue=` al elegir una incidencia de la
 * cola) **no tocan el scroll**: la selección cambia la ficha sin
 * arrastrar la página.
 *
 * Cajón lateral (móvil/tablet): el estado vive en `uiStore.sidebarOpen`;
 * aquí se pliega al cambiar de ruta, al pasar a escritorio (`useMediaQuery`)
 * y con la tecla `Escape`.
 *
 * Espera de hidratación: mientras `authStore.isHydrating` (lanzado por
 * `main.jsx` al arrancar) el `main` muestra el fallback de carga en
 * lugar de `<Outlet />`. Así, en una carga directa de URL, las vistas
 * que dependen de la membresía montan con el estado ya restaurado y
 * nunca llegan a pintar "Sin comunidad asignada".
 *
 * @param {Object} [props]
 * @param {import('react').ReactNode} [props.children] - Contenido alternativo al `Outlet`.
 * @returns {JSX.Element} Estructura `skip-link` + lateral + barra + `main`.
 */
export default function AppLayout({ children }) {
  const location = useLocation();
  const navigationType = useNavigationType();
  const sidebarOpen = useUiStore(selectSidebarOpen);
  const closeSidebar = useUiStore((state) => state.closeSidebar);
  const isDesktop = useMediaQuery("(min-width: 1024px)");
  const { isHydrating } = useAuth();
  const previousKeyRef = useRef(location.key);

  // El salto al inicio solo corresponde a un cambio de ruta o a un
  // `POP`: la clave de historial cambia también al cambiar la
  // búsqueda, y con ella se disparaba `scrollTo(0, 0)` al elegir una
  // incidencia de la cola. La posición se sigue guardando por clave
  // para que el botón atrás restaure dónde estaba cada entrada.
  const lastPathRef = useRef(null);
  useEffect(() => {
    const key = location.key;
    const pathChanged = lastPathRef.current !== location.pathname;
    lastPathRef.current = location.pathname;
    const saved = scrollPositions.get(key);
    const target = navigationType === "POP" && saved !== undefined ? saved : 0;
    if (pathChanged || navigationType === "POP") {
      if (typeof window.scrollTo === "function") {
        window.scrollTo(0, target);
      }
    }
    return () => {
      scrollPositions.set(key, window.scrollY);
    };
  }, [location.key, location.pathname, navigationType]);

  // Cada navegación pliega el cajón móvil (el estado previo era residual).
  useEffect(() => {
    if (previousKeyRef.current === location.key) return;
    previousKeyRef.current = location.key;
    closeSidebar();
  }, [location.key, closeSidebar]);

  // En escritorio no hay cajón: cualquier estado abierto es residual.
  useEffect(() => {
    if (isDesktop && sidebarOpen) closeSidebar();
  }, [isDesktop, sidebarOpen, closeSidebar]);

  // `Escape` cierra el cajón mientras esté abierto.
  useEffect(() => {
    if (!sidebarOpen) return undefined;
    const onKeyDown = (event) => {
      if (event.key === "Escape") closeSidebar();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [sidebarOpen, closeSidebar]);

  return (
    <>
      <SkipLink />
      <div className="app-shell">
        <Sidebar open={sidebarOpen} />
        <Topbar />
        <main id="main-content" tabIndex={-1} className="app-main">
          <div className="app-main__container">
            {/* Mientras hidrata la sesión (solo en cargas directas):
                la vista aún no monta, así que no puede mostrar el
                estado vacío "Sin comunidad asignada". */}
            {isHydrating ? (
              <div className="route-fallback" role="status" aria-live="polite">
                <p className="route-fallback__text">Cargando…</p>
              </div>
            ) : (
              (children ?? <Outlet />)
            )}
          </div>
        </main>
        <Footer wide />
      </div>
    </>
  );
}
