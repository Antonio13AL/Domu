import { useEffect } from 'react';
import { Outlet, useLocation, useNavigationType } from 'react-router-dom';
import SkipLink from './SkipLink.jsx';

/**
 * Posiciones de scroll por clave de historial (módulo: sobreviven a los
 * cambios de layout y solo se mantienen en memoria de la sesión).
 * @type {Map<string, number>}
 */
const scrollPositions = new Map();

/**
 * Armazón de la aplicación autenticada.
 *
 * Estructura de landmarks: `SkipLink` (primer elemento enfocable) y
 * `<main id="main-content">` como destino del mismo, con `<Outlet />` para
 * la vista de la ruta.
 *
 * Restauración de scroll: al navegar (`PUSH`/`REPLACE`) vuelve al inicio
 * y, en un `POP` (botón atrás/adelante), recupera la posición guardada para
 * esa clave de historial.
 *
 * @param {Object} [props]
 * @param {import('react').ReactNode} [props.children] - Contenido alternativo al `Outlet`.
 * @returns {JSX.Element} Estructura `skip-link` + `main` de la aplicación.
 */
export default function AppLayout({ children }) {
  const location = useLocation();
  const navigationType = useNavigationType();

  useEffect(() => {
    const key = location.key;
    const saved = scrollPositions.get(key);
    const target = navigationType === 'POP' && saved !== undefined ? saved : 0;

    if (typeof window.scrollTo === 'function') {
      window.scrollTo(0, target);
    }

    return () => {
      scrollPositions.set(key, window.scrollY);
    };
  }, [location.key, navigationType]);

  return (
    <>
      <SkipLink />
      <div className="app-shell">
        <main id="main-content" tabIndex={-1} className="app-main">
          <div className="app-main__container">{children ?? <Outlet />}</div>
        </main>
      </div>
    </>
  );
}
