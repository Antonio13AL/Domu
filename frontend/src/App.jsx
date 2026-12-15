import { lazy, Suspense } from "react";
import { BrowserRouter, Route, Routes } from "react-router-dom";
import AppLayout from "./components/layout/AppLayout.jsx";
import AuthLayout from "./components/layout/AuthLayout.jsx";
import AllowedRoles from "./components/guards/AllowedRoles.jsx";
import GuestRoute from "./components/guards/GuestRoute.jsx";
import ProtectedRoute from "./components/guards/ProtectedRoute.jsx";
import RoleRedirect from "./components/guards/RoleRedirect.jsx";
import { ROLES } from "./utils/permissions.js";
import "./App.css";

// Vistas cargadas bajo demanda: Vite emite un chunk por ruta.
const Dashboard = lazy(() => import("./views/user/Dashboard.jsx"));
const IssuesView = lazy(() => import("./views/user/issues/IssuesView.jsx"));
const IssueCreateView = lazy(() =>
  import("./views/user/issues/IssueCreateView.jsx")
);
const IssueDetailView = lazy(() =>
  import("./views/user/issues/IssueDetailView.jsx")
);
const BookingsView = lazy(() =>
  import("./views/user/bookings/BookingsView.jsx")
);
const BookingCreateView = lazy(() =>
  import("./views/user/bookings/BookingCreateView.jsx")
);
const BookingEditView = lazy(() =>
  import("./views/user/bookings/BookingEditView.jsx")
);
const MeetingsView = lazy(() => import("./views/user/meetings/MeetingsView.jsx"));
const VotesView = lazy(() => import("./views/user/meetings/VotesView.jsx"));
const MeetingCreateView = lazy(() =>
  import("./views/user/meetings/MeetingCreateView.jsx")
);
const MeetingDetailView = lazy(() =>
  import("./views/user/meetings/MeetingDetailView.jsx")
);
const MeetingEditView = lazy(() =>
  import("./views/user/meetings/MeetingEditView.jsx")
);
const VoteDetailView = lazy(() =>
  import("./views/user/meetings/VoteDetailView.jsx")
);
const ProfileView = lazy(() => import("./views/user/profile/ProfileView.jsx"));
const ForbiddenView = lazy(() => import("./views/common/ForbiddenView.jsx"));
const NotFoundView = lazy(() => import("./views/common/NotFoundView.jsx"));
const LoginView = lazy(() => import("./views/auth/LoginView.jsx"));
const RegisterView = lazy(() => import("./views/auth/RegisterView.jsx"));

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
 * - `BrowserRouter` envuelve la aplicación y cada vista se importa con
 *   `React.lazy` dentro de un `Suspense` común (bundle partido por ruta).
 * - Público (`GuestRoute`): `/login` y `/register`; con sesión redirige a `/`.
 * - Protegido (`ProtectedRoute`): sin sesión redirige a `/login`
 *   conservando el destino original sanitizado en `location.state.from`.
 * - Roles (`AllowedRoles`): solo `NEIGHBOR` y `PRESIDENT` entran al área;
 *   cualquier otro rol cae en `/403` (sin bucle, porque la propia vista queda
 *   fuera de la comprobación).
 * - Destino por rol (`RoleRedirect`): la ruta índice resuelve el destino
 *   del rol mediante `resolveHomePath()` y muestra el panel cuando ya se está
 *   en él.
 * - Comodín `*`: público, resuelve en `404` dentro del armazón general.
 *
 * @returns {JSX.Element} Router con el árbol de rutas.
 */
export default function App() {
  return (
    <BrowserRouter>
      <Suspense fallback={<RouteFallback />}>
        <Routes>
          {/* Rutas públicas de acceso: sin sesión. Un único `AuthLayout`
              decide el panel lateral con la ruta (confianza en
              `/login`, guía de alta en `/register`). */}
          <Route element={<GuestRoute />}>
            <Route element={<AuthLayout />}>
              <Route path="/login" element={<LoginView />} />
              <Route path="/register" element={<RegisterView />} />
            </Route>
          </Route>

          {/* Rutas protegidas: requieren sesión y rol admitido. */}
          <Route element={<ProtectedRoute />}>
            <Route
              element={
                <AllowedRoles
                  allowedRoles={[ROLES.NEIGHBOR, ROLES.PRESIDENT]}
                />
              }
            >
              <Route element={<AppLayout />}>
                {/* Inicio: resuelve el destino por rol y pinta el panel */}
                <Route
                  index
                  element={
                    <RoleRedirect>
                      <Dashboard />
                    </RoleRedirect>
                  }
                />
                {/* Incidencias de la comunidad (listado paginado) */}
                <Route path="/issues" element={<IssuesView />} />
                {/* Alta de incidencia (formulario con validación) */}
                <Route path="/issues/new" element={<IssueCreateView />} />
                {/* Ficha de detalle de una incidencia */}
                <Route path="/issues/:issueId" element={<IssueDetailView />} />
                {/* Reservas de espacios comunes (listado role-aware) */}
                <Route path="/bookings" element={<BookingsView />} />
                {/* Alta de reserva (formulario con validación en cliente) */}
                <Route path="/bookings/new" element={<BookingCreateView />} />
                {/* Edición de una reserva pendiente (autor o presidente) */}
                <Route
                  path="/bookings/:bookingId/edit"
                  element={<BookingEditView />}
                />
                {/* Juntas y votaciones de la comunidad (listado paginado) */}
                <Route path="/meetings" element={<MeetingsView />} />
                {/* Todas las votaciones de la comunidad (agregado) */}
                <Route path="/votes" element={<VotesView />} />
                {/* Convocatoria y edición de juntas (solo presidentes) */}
                <Route element={<AllowedRoles allowedRoles={[ROLES.PRESIDENT]} />}>
                  <Route path="/meetings/new" element={<MeetingCreateView />} />
                  <Route
                    path="/meetings/:meetingId/edit"
                    element={<MeetingEditView />}
                  />
                </Route>
                {/* Detalle de junta: acta y asistencia */}
                <Route path="/meetings/:meetingId" element={<MeetingDetailView />} />
                {/* Votación de una junta: emisión del voto */}
                <Route
                  path="/meetings/:meetingId/votes/:voteId"
                  element={<VoteDetailView />}
                />
                {/* Perfil: edición de datos personales y cuenta */}
                <Route path="/profile" element={<ProfileView />} />
                {/* Acceso denegado (AllowedRoles / CommunityGuard / OwnerGuard) */}
                <Route path="/403" element={<ForbiddenView />} />
              </Route>
            </Route>
          </Route>

          {/* Comodín: cualquier dirección desconocida, siempre accesible. */}
          <Route path="*" element={<NotFoundView />} />
        </Routes>
      </Suspense>
    </BrowserRouter>
  );
}
