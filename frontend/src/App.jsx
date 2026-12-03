import { lazy, Suspense } from 'react';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import AppLayout from './components/layout/AppLayout.jsx';
import './App.css';

// Vistas cargadas bajo demanda: Vite emite un chunk por ruta.
const Dashboard = lazy(() => import('./views/user/Dashboard.jsx'));
const ForbiddenView = lazy(() => import('./views/common/ForbiddenView.jsx'));
const NotFoundView = lazy(() => import('./views/common/NotFoundView.jsx'));

/**
 * Fallback accesible mientras la vista de la ruta termina de cargar.
 *
 * `role="status"` + `aria-live="polite"` anuncia el cambio a lectores de
 * pantalla.
 *
 * @returns {JSX.Element} Indicador de carga de ruta.
 */
function RouteFallback() {
  return (
    <div className="route-fallback" role="status" aria-live="polite">
      <p className="route-fallback__text">Cargando…</p>
    </div>
  );
}

/**
 * Árbol de rutas de Domu.
 *
 * - `BrowserRouter` envuelve toda la aplicación.
 * - Cada vista se importa con `React.lazy` y se resuelve dentro de un
 *   `Suspense` común, de modo que el bundle se parte por ruta.
 * - El mapa de rutas completo (`/login`, `/register`, `/issues`, …);
 *   aquí solo se montan las rutas cuya vista existe hoy.
 *   El grupo público de acceso se declarará cuando existan sus vistas
 *
 * @returns {JSX.Element} Router con el árbol de rutas.
 */
export default function App() {
  return (
    <BrowserRouter>
      <Suspense fallback={<RouteFallback />}>
        <Routes>
          {/* Rutas protegidas: agrupadas bajo `AppLayout` (ya expone `<Outlet />`).
              Se añadirá aquí `ProtectedRoute` y, alrededor, el grupo público. */}
          <Route element={<AppLayout />}>
            {/* Inicio autenticado */}
            <Route index element={<Dashboard />} />
            {/* Acceso denegado por rol o propiedad (AllowedRoles / CommunityGuard / OwnerGuard) */}
            <Route path="/403" element={<ForbiddenView />} />
            {/* Comodín: cualquier dirección desconocida */}
            <Route path="*" element={<NotFoundView />} />
          </Route>
        </Routes>
      </Suspense>
    </BrowserRouter>
  );
}
