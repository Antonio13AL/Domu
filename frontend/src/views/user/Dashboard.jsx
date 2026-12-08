import { useEffect } from "react";
import { getSummary } from "../../api/dashboardApi.js";
import AsyncState from "../../components/states/AsyncState.jsx";
import EmptyState from "../../components/ui/EmptyState.jsx";
import { useApi } from "../../hooks/useApi.jsx";
import { useAuth } from "../../hooks/useAuth.jsx";
import { useDocumentTitle } from "../../hooks/useDocumentTitle.jsx";
import {
  selectCommunity,
  selectMembership,
  useCommunityStore,
} from "../../stores/communityStore.js";
import CommunityMetrics from "./dashboard/CommunityMetrics.jsx";
import KpiGrid from "./dashboard/KpiGrid.jsx";
import NextEvent from "./dashboard/NextEvent.jsx";
import QuickActions from "./dashboard/QuickActions.jsx";
import Welcome from "./dashboard/Welcome.jsx";
import styles from "./Dashboard.module.css";

/**
 * Convierte el bloque `kpis` del resumen en indicadores de la rejilla.
 *
 * @param {Record<string, unknown>|null} kpis - Bloque `kpis` del resumen.
 * @returns {Array<{id: string, label: string, value: number}>} Indicadores.
 */
function buildKpiItems(kpis) {
  if (!kpis) return [];
  const items = [];
  const add = (id, label) => {
    if (typeof kpis[id] === "number") items.push({ id, label, value: kpis[id] });
  };
  add("open_issues", "Incidencias abiertas");
  add("pending_votes", "Votaciones pendientes");
  add("pending_bookings", "Reservas pendientes");
  return items;
}

/**
 * Extrae las métricas de comunidad si el bloque las trae.
 *
 * Doble condición: el rol de sesión debe ser `PRESIDENT` (regla UI
 * condicional, vía `hasRole`) **y** el payload debe traer
 * `active_members` (forma del resumen del presidente). Así un vecino
 * nunca ve la sección «Comunidad» aunque el payload la trajera, y un
 * presidente sin métricas no ve una sección hueca.
 *
 * @param {Record<string, unknown>|null} kpis - Bloque `kpis` del resumen.
 * @param {boolean} isPresident - `true` si la sesión es `PRESIDENT`.
 * @returns {object|null} Métricas para `CommunityMetrics` o `null`.
 */
function selectMetrics(kpis, isPresident) {
  if (!isPresident || !kpis?.active_members) return null;
  return {
    active_members: kpis.active_members,
    issues_by_status: kpis.issues_by_status,
    bookings_by_status: kpis.bookings_by_status,
  };
}

/**
 * ¿El resumen no trae nada renderizable? (estado vacío)
 *
 * Un KPI numérico (aunque sea `0`), un próximo evento o las métricas
 * de comunidad cuentan como datos; solo un `kpis` ausente o sin
 * ninguno de ellos activa el `EmptyState`.
 *
 * @param {unknown} payload - Sobre `{ summary }` devuelto por `useApi`.
 * @returns {boolean} `true` si no hay nada que mostrar.
 */
function isEmptySummary(payload) {
  const kpis = payload?.summary?.kpis;
  if (!kpis || typeof kpis !== "object") return true;
  const hasNumeric = Object.values(kpis).some(
    (value) => typeof value === "number",
  );
  return (
    !hasNumeric && !kpis.next_meeting && !kpis.next_booking && !kpis.active_members
  );
}

/**
 * Accesos rápidos del panel según el rol de la sesión.
 *
 * La reserva es una acción personal del vecino; el presidente entra
 * por su listado de gestión. Los destinos apuntan a los módulos del
 * área: hasta que esas rutas existan en el árbol, la dirección
 * resuelve en el 404 con salida al inicio.
 *
 * @param {string|null} role - Rol de la sesión (`NEIGHBOR`/`PRESIDENT`).
 * @returns {Array<{to: string, label: string}>} Enlaces del panel.
 */
function buildQuickActions(role) {
  const report = { to: "/issues/new", label: "Reportar incidencia" };
  const meetings = { to: "/meetings", label: "Ver reuniones" };
  const bookings =
    role === "PRESIDENT"
      ? { to: "/bookings", label: "Gestionar reservas" }
      : { to: "/bookings/new", label: "Reservar espacio" };
  return [report, bookings, meetings];
}

/**
 * Panel de inicio del usuario autenticado (ruta índice `/`).
 *
 * Orquestador delgado: `Welcome` recibe la sesión; `dashboardApi.getSummary`
 * (vía `useApi` + `AsyncState`) aporta los datos reales del panel con los
 * tres estados del patrón —carga, error y vacío—; el detalle de la
 * comunidad activa (`communityStore.loadCommunity`) alimenta el nombre de
 * la bienvenida; las métricas de comunidad se pintan solo con sesión
 * `PRESIDENT` (`hasRole`); y `QuickActions` recibe la lista de accesos
 * rápidos construida desde el rol de la sesión.
 *
 * @returns {JSX.Element} Sección de inicio con un único `h1`.
 */
export default function Dashboard() {
  useDocumentTitle("Inicio");
  const { user, role, hasRole } = useAuth();
  const { data, loading, error, refetch } = useApi(getSummary, {
    immediate: true,
  });

  // Comunidad activa: el detalle (`community.name`) se carga una sola
  // vez con `loadCommunity` (el store ya gestiona `loading`/`error`).
  // Si la llamada falla, el saludo sigue funcionando y el nombre
  // simplemente no se muestra.
  const membership = useCommunityStore(selectMembership);
  const community = useCommunityStore(selectCommunity);
  const communityId = membership?.id_community;

  useEffect(() => {
    if (communityId === null || communityId === undefined || community) return;
    if (useCommunityStore.getState().status === "loading") return;
    useCommunityStore.getState().loadCommunity(communityId).catch(() => {
      // Sin detalle no hay nombre.
    });
  }, [communityId, community]);

  const communityName = community?.name ?? membership?.name ?? null;

  return (
    <div className={styles.dashboard}>
      <Welcome
        name={user?.name}
        userRole={role}
        communityName={communityName}
      />

      <AsyncState
        loading={loading}
        error={error}
        data={data}
        onRetry={refetch}
        isEmpty={isEmptySummary}
        empty={
          <EmptyState title="Sin datos todavía">
            Cuando haya actividad en tu comunidad, tus indicadores aparecerán
            aquí.
          </EmptyState>
        }
      >
        {(payload) => {
          const kpis = payload?.summary?.kpis ?? null;
          return (
            <>
              <KpiGrid items={buildKpiItems(kpis)} />
              <NextEvent
                meeting={kpis?.next_meeting ?? null}
                booking={kpis?.next_booking ?? null}
              />
              <CommunityMetrics
                metrics={selectMetrics(kpis, hasRole("PRESIDENT"))}
              />
            </>
          );
        }}
      </AsyncState>

      <QuickActions actions={buildQuickActions(role)} />
    </div>
  );
}
