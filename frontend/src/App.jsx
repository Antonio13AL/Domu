import { lazy, Suspense } from 'react';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import AppLayout from './components/layout/AppLayout.jsx';
import GuestRoute from './components/guards/GuestRoute.jsx';
import ProtectedRoute from './components/guards/ProtectedRoute.jsx';
import './App.css';

// Vistas cargadas bajo demanda: Vite emite un chunk por ruta.
const Dashboard = lazy(() => import('./views/user/Dashboard.jsx'));
const ForbiddenView = lazy(() => import('./views/common/ForbiddenView.jsx'));
const NotFoundView = lazy(() => import('./views/common/NotFoundView.jsx'));
const LoginView = lazy(() => import('./views/auth/LoginView.jsx'));

/**
 * Fallback accesible mientras la vista de la ruta termina de cargar.
 *
 * role="status" + aria-live="polite" anuncia el cambio a lectores de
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
 * - BrowserRouter envuelve toda la aplicación y cada vista se importa con
 *   React.lazy dentro de un Suspense común (bundle partido por ruta).
 * - Grupo público (GuestRoute): pantallas de acceso; si ya hay sesión
 *   redirigen a `/`.
 * - Grupo protegido (`ProtectedRoute`): sin sesión redirige a /login
 *   conservando el destino original en `location.state.from` (sanitizado).
 * - Comodín *: público, resuelve en 404 dentro del armazón general.
 *
 * @returns {JSX.Element} Router con el árbol de rutas.
 */
export default function App() {
  return (
    <BrowserRouter>
      <Suspense fallback={<RouteFallback />}>
        <Routes>
          {/* Rutas públicas de acceso: sin sesión. `/register` se añadirá
              cuando exista su vista. */}
          <Route element={<GuestRoute />}>
            <Route path="/login" element={<LoginView />} />
          </Route>

          {/* Rutas protegidas: requieren sesión y se sirven bajo AppLayout. */}
          <Route element={<ProtectedRoute />}>
            <Route element={<AppLayout />}>
              {/* Inicio autenticado */}
              <Route index element={<Dashboard />} />
              {/* Acceso denegado por rol o propiedad (AllowedRoles / CommunityGuard / OwnerGuard) */}
              <Route path="/403" element={<ForbiddenView />} />
            </Route>
          </Route>

          {/* Comodín: cualquier dirección desconocida, siempre accesible. */}
          <Route element={<AppLayout />}>
            <Route path="*" element={<NotFoundView />} />
          </Route>
        </Routes>
      </Suspense>
    </BrowserRouter>
  );
}
