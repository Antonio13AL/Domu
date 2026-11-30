import { Outlet } from 'react-router-dom';

/**
 * Armazón de la aplicación autenticada.
 *
 * Restaura el punto de montaje mínimo que consume `src/App.jsx`:
 * enlace de salto accesible y `<main id="main-content">` como destino
 * del mismo. Los sub-bloques siguientes ampliarán este componente con
 * `Sidebar`, `Topbar` y el árbol de rutas.
 *
 * @param {Object} props
 * @param {import('react').ReactNode} [props.children] - Contenido alternativo al `Outlet`.
 * @returns {JSX.Element} Estructura `skip-link` + `main` de la aplicación.
 */
export default function AppLayout({ children }) {
  return (
    <>
      <a className="skip-link" href="#main-content">
        Saltar al contenido principal
      </a>

      <div className="app-shell">
        <main id="main-content" tabIndex={-1} className="app-main">
          <div className="app-main__container">{children ?? <Outlet />}</div>
        </main>
      </div>
    </>
  );
}
