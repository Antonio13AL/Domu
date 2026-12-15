import { useEffect } from "react";
import { Link, useNavigate } from "react-router-dom";
import { getSummary } from "../../api/dashboardApi.js";
import { getIssues } from "../../api/issuesApi.js";
import { getMeetings } from "../../api/meetingsApi.js";
import { getBookings } from "../../api/bookingsApi.js";
import { getVotes, getVoteResults } from "../../api/votesApi.js";
import ArrowIcon from "../../assets/arrow.svg?react";
import CalendarIcon from "../../assets/calendar.svg?react";
import ChevronRightIcon from "../../assets/chevron_right.svg?react";
import ConciergeIcon from "../../assets/concierge.svg?react";
import ElevatorIcon from "../../assets/elevator.svg?react";
import FileIcon from "../../assets/file.svg?react";
import IssuesIcon from "../../assets/issues.svg?react";
import KeyIcon from "../../assets/key.svg?react";
import LeafIcon from "../../assets/leaf.svg?react";
import LockIcon from "../../assets/lock.svg?react";
import MeetingsIcon from "../../assets/meetings.svg?react";
import PhoneIcon from "../../assets/phone.svg?react";
import PlusIcon from "../../assets/plus.svg?react";
import ShieldIcon from "../../assets/shield.svg?react";
import SyncIcon from "../../assets/sync.svg?react";
import VoteIcon from "../../assets/vote.svg?react";
import AsyncState from "../../components/states/AsyncState.jsx";
import Alert from "../../components/ui/Alert.jsx";
import Badge from "../../components/ui/Badge.jsx";
import Button from "../../components/ui/Button.jsx";
import Card from "../../components/ui/Card.jsx";
import EmptyState from "../../components/ui/EmptyState.jsx";
import ListRow from "../../components/ui/ListRow.jsx";
import ProgressBar from "../../components/ui/ProgressBar.jsx";
import Skeleton from "../../components/ui/Skeleton.jsx";
import StatCard from "../../components/ui/StatCard.jsx";
import { useApi } from "../../hooks/useApi.jsx";
import { useAuth } from "../../hooks/useAuth.jsx";
import { useDocumentTitle } from "../../hooks/useDocumentTitle.jsx";
import {
  selectCommunity,
  selectMembership,
  useCommunityStore,
} from "../../stores/communityStore.js";
import {
  formatDate,
  formatDateTime,
  formatTime,
  getBookingStatusLabel,
  getIssueStatusLabel,
  getRelativeTimeLabel,
  getRoleLabel,
  getVoteStatusLabel,
  todayIso,
} from "../../utils/formatters.js";
import styles from "./Dashboard.module.css";

/* ============================================================
   Contactos fijos (la API no expone contactos de la comunidad)
   ============================================================ */

/**
 * Contactos: conserjería, ascensores y seguros.
 *
 * Son datos fijos de configuración: no hay endpoint de contactos,
 * así que se quedan en la vista.
 *
 * `icon` es el componente SVG importado de `src/assets/`.
 *
 * @type {Array<{id: string, name: string, meta: string,
 *   phone: string,
 *   icon: import('react').ComponentType<{width?: number, height?: number}>}>}
 */
const CONTACTS = [
  {
    id: "concierge",
    name: "Manuel González",
    meta: "Conserje Titular • Garita Principal",
    phone: "+34910000000",
    icon: ConciergeIcon,
  },
  {
    id: "elevator",
    name: "Otis Urgencias 24h",
    meta: "ID Instalación: #MAD-88214",
    phone: "900000000",
    icon: ElevatorIcon,
  },
  {
    id: "insurance",
    name: "Mapfre Seguros Edificio",
    meta: "Póliza: 994-1184-B",
    phone: "902000000",
    icon: ShieldIcon,
  },
];

/** Días de la semana cortos (se leen del ISO sin desfase horario). */
const WEEKDAYS = ["DOM", "LUN", "MAR", "MIÉ", "JUE", "VIE", "SÁB"];

/** Meses en español (índice0 = enero). */
const MONTHS = [
  "Enero",
  "Febrero",
  "Marzo",
  "Abril",
  "Mayo",
  "Junio",
  "Julio",
  "Agosto",
  "Septiembre",
  "Octubre",
  "Noviembre",
  "Diciembre",
];

/* ============================================================
   Helpers de datos (no son componentes: devuelven datos)
   ============================================================ */

/**
 * Descompone un `YYYY-MM-DD` en día de semana, día del mes, mes y año.
 *
 * Se construye la fecha con el constructor local (año, mes-1, día)
 * para que el navegador no aplique el desfase UTC.
 *
 * @param {string} iso - Fecha en formato ISO de fecha.
 * @returns {{dow: string, day: string, month: number, year: number}} Partes.
 */
function dateParts(iso) {
  const empty = { dow: "", day: "", month: -1, year: 0 };
  if (typeof iso !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) {
    return empty;
  }
  const [year, month, day] = iso.split("-").map(Number);
  return {
    dow: WEEKDAYS[new Date(year, month - 1, day).getDay()],
    day: String(day).padStart(2, "0"),
    month: month - 1,
    year,
  };
}

/**
 * Datos complementarios del panel: incidencias recientes y urgentes,
 * juntas, reservas y la votación de la próxima junta.
 *
 * Se piden juntos para que las tarjetas, el aviso, el calendario y la
 * bitácora compartan una única pasada de red; si alguno falla, la
 * tarjeta correspondiente muestra su estado vacío (el resumen del
 * panel, con su propio `AsyncState`, sigue siendo el que gestiona
 * errores y reintento).
 *
 * @param {{signal?: AbortSignal}} options - Contexto de `useApi`.
 * @param {number|string} communityId - Comunidad activa.
 * @returns {Promise<object>} Bloque con listados y derivados.
 */
async function fetchPanel(options, communityId) {
  const hoy = todayIso();
  const [issues, urgent, meetings, bookings] = await Promise.all([
    getIssues(communityId, { limit: 5, order: "desc" }, options),
    getIssues(
      communityId,
      { priority: "URGENT", limit: 2, order: "desc" },
      options,
    ),
    getMeetings(communityId, { sort: "date", order: "asc", limit: 10 }, options),
    getBookings(
      communityId,
      { sort: "created_at", order: "desc", limit: 10 },
      options,
    ),
  ]);

  // Próxima junta real (la misma que consume el calendario y la
  // votación): futura y no cancelada, ordenadas por fecha.
  const upcoming = (meetings.meetings ?? []).filter(
    (meeting) => meeting.date >= hoy && meeting.state !== "CANCELLED",
  );
  const meeting = upcoming[0] ?? null;

  let vote = null;
  let results = null;
  if (meeting) {
    const voteList = await getVotes(
      meeting.id_meeting,
      { limit: 5, order: "asc" },
      options,
    );
    const votes = voteList.votes ?? [];
    // Para un vecino los resultados solo se abren con la votación
    // cerrada; el `PRESIDENT` también los pide cerrados (mismo dato).
    vote = votes.find((item) => item.status === "OPEN") ?? votes[0] ?? null;
    if (vote && vote.status === "CLOSED") {
      results = await getVoteResults(vote.id_vote, options);
    }
  }

  return { issues, urgent, meetings, bookings, meeting, vote, results };
}

/**
 * Extrae las métricas de comunidad si el bloque las trae.
 *
 * Doble condición: el rol de sesión debe ser `PRESIDENT` (regla UI
 * condicional, vía `hasRole`) y el payload debe traer
 * `active_members`. Así un vecino nunca ve la sección "Comunidad".
 *
 * @param {Record<string, unknown>|null} kpis - Bloque `kpis` del resumen.
 * @param {boolean} isPresident - `true` si la sesión es `PRESIDENT`.
 * @returns {object|null} Métricas para la sección o `null`.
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
 * Panel de inicio del usuario autenticado (ruta índice `/`).
 *
 * Estructura: HUD con el único `h1` → `AsyncState` sobre
 * `dashboardApi.getSummary` para la fila de indicadores → rejilla
 * 7/5 con las dos columnas fijas siempre visibles. Los datos
 * complementarios (incidencias, juntas, reservas y votaciones) salen
 * de `fetchPanel` en un segundo `useApi`.
 *
 * @returns {JSX.Element} Sección de inicio con un único `h1`.
 */
export default function Dashboard() {
  useDocumentTitle("Inicio");
  const navigate = useNavigate();
  const { user, role, hasRole } = useAuth();
  const { data, loading, error, refetch } = useApi(getSummary, {
    immediate: true,
  });

  // Comunidad activa: el detalle se carga una sola vez con
  // `loadCommunity`; si falla, el saludo sigue funcionando.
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

  // Datos complementarios del panel (una sola pasada de red).
  const { data: panelData, execute: runPanel } = useApi(fetchPanel, {
    immediate: false,
  });
  useEffect(() => {
    if (communityId === null || communityId === undefined) return;
    runPanel(communityId);
  }, [communityId, runPanel]);

  // Derivados de sesión y resumen.
  const communityName = community?.name ?? membership?.name ?? null;
  const roleLabel = getRoleLabel(role);
  const unitTag = [membership?.housing, community?.city]
    .filter(Boolean)
    .join(" • ");
  const kpis = data?.summary?.kpis ?? null;
  const metrics = selectMetrics(kpis, hasRole("PRESIDENT"));
  const members = metrics?.active_members ?? null;
  const issueCounts = metrics?.issues_by_status ?? null;
  const bookingCounts = metrics?.bookings_by_status ?? null;

  // Derivados del bloque complementario.
  const recentIssues = panelData?.issues?.issues ?? [];
  const urgentTotal = panelData?.urgent?.total ?? 0;
  const urgentIssues = panelData?.urgent?.issues ?? [];
  const listMeeting = panelData?.meeting ?? null;
  const vote = panelData?.vote ?? null;
  const voteResults = panelData?.results ?? null;
  const recentBookings = panelData?.bookings?.bookings ?? [];
  const hoy = todayIso();

  // Calendario: próximas juntas + próximas reservas, fusionadas y
  // ordenadas por fecha (máximo cuatro hitos).
  const upcomingMeetings = (panelData?.meetings?.meetings ?? [])
    .filter((meeting) => meeting.date >= hoy && meeting.state !== "CANCELLED")
    .slice(0, 2);
  const upcomingBookings = recentBookings
    .filter((booking) => booking.booking_date >= hoy)
    .sort((a, b) =>
      a.booking_date < b.booking_date ? -1 : a.booking_date > b.booking_date ? 1 : 0,
    )
    .slice(0, 2);
  const firstMeetingId = upcomingMeetings[0]?.id_meeting ?? null;
  const calendarEvents = panelData
    ? [
        ...upcomingMeetings.map((meeting) => ({
          key: `m-${meeting.id_meeting}`,
          date: meeting.date,
          title: meeting.title,
          meta: `${formatTime(meeting.start_time)} • ${
            meeting.type === "EXTRAORDINARY" ? "Extraordinaria" : "Ordinaria"
          }`,
          highlight: meeting.id_meeting === firstMeetingId,
          icon: MeetingsIcon,
        })),
        ...upcomingBookings.map((booking) => ({
          key: `b-${booking.id_booking}`,
          date: booking.booking_date,
          title: `Reserva · ${booking.space_name}`,
          meta: `${formatTime(booking.start_time)} – ${formatTime(
            booking.end_time,
          )} • ${getBookingStatusLabel(booking.status)}`,
          highlight: false,
          icon: CalendarIcon,
        })),
      ]
        .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0))
        .slice(0, 4)
    : [];

  // Bitácora: incidencias y reservas recientes por fecha de alta.
  const activityItems = panelData
    ? [
        ...recentIssues.map((issue) => ({
          key: `i-${issue.id_issue}`,
          at: issue.created_at,
          title: issue.title,
          meta: `Incidencia · ${getIssueStatusLabel(issue.status)}`,
          icon: IssuesIcon,
          alt: false,
        })),
        ...recentBookings.slice(0, 3).map((booking) => ({
          key: `b-${booking.id_booking}`,
          at: booking.created_at,
          title: `Reserva · ${booking.space_name}`,
          meta: `${getBookingStatusLabel(booking.status)} · ${formatDate(
            booking.booking_date,
          )}`,
          icon: CalendarIcon,
          alt: true,
        })),
      ]
        .sort((a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : 0))
        .slice(0, 3)
    : [];

  return (
    <div className={styles.dashboard}>
      {/* ---------- HUD de bienvenida (único h1 de la vista) ---------- */}
      <section className={styles.hud} aria-labelledby="dashboard-title">
        <span className={styles.glow} aria-hidden="true" />
        <div className={styles.intro}>
          <div className={styles.tags}>
            {roleLabel ? (
              <Badge variant="info" dot>
                {roleLabel}
              </Badge>
            ) : null}
            {unitTag ? <span className={styles.unit}>{unitTag}</span> : null}
          </div>
          <h1 id="dashboard-title" className={styles.title}>
            {user?.name ? (
              <>
                Hola, <span className={styles.name}>{user.name}</span>
              </>
            ) : (
              "Hola"
            )}
          </h1>
          <p className={styles.lead}>
            {communityName ? (
              <>
                Supervisión y operaciones en tiempo real del inmueble{" "}
                <strong className={styles.community}>{communityName}</strong>.
              </>
            ) : (
              "Aquí encontrarás el resumen de tu comunidad: incidencias, reuniones y reservas en un solo lugar."
            )}
          </p>
        </div>
        <div className={styles.actions}>
          <Badge variant="success" dot className={styles.status}>
            Estado Cuotas: Al corriente de pago
          </Badge>
          <Button variant="secondary">
            <FileIcon width={16} height={16} />
            Mis Recibos
          </Button>
        </div>
      </section>

      {/* ---------- Fila de indicadores (estado del resumen) ---------- */}
      <AsyncState
        loading={loading}
        error={error}
        data={data}
        onRetry={refetch}
        isEmpty={isEmptySummary}
        skeleton={
          <div className={styles.skeletonGrid}>
            {[0, 1, 2, 3].map((n) => (
              <Skeleton key={n} variant="rect" height="12rem" />
            ))}
          </div>
        }
        empty={
          <EmptyState title="Sin datos todavía">
            Cuando haya actividad en tu comunidad, tus indicadores aparecerán
            aquí.
          </EmptyState>
        }
      >
        {(payload) => {
          const rowKpis = payload?.summary?.kpis ?? null;
          const summaryMeeting = rowKpis?.next_meeting ?? null;
          const booking = rowKpis?.next_booking ?? null;
          // La junta real viene de la lista (trae tipo y orden del día);
          // si aún no ha llegado, se usa la del resumen.
          const meeting = listMeeting ?? summaryMeeting;
          const openIssues = rowKpis?.open_issues;
          const hasMeeting = Boolean(meeting);
          const hasBooking = Boolean(booking);
          const count = typeof openIssues === "number" ? openIssues : null;
          const isClear = count === 0;
          return (
            <section className={styles.row} aria-labelledby="kpi-row-title">
              <h2 id="kpi-row-title" className="sr-only">
                Indicadores
              </h2>
              <div className={styles.kpiGrid}>
                {/* Convocatoria: próxima junta real + datos de la lista. */}
                <StatCard
                  className={styles.widget}
                  icon={<MeetingsIcon width={16} height={16} />}
                  label="Convocatoria Oficial"
                  badge={
                    <Badge variant={hasMeeting ? "success" : "neutral"} dot>
                      {hasMeeting ? "Convocada" : "Sin convocatoria"}
                    </Badge>
                  }
                  value={hasMeeting ? formatDate(meeting.date) : "Próxima junta"}
                  context={
                    hasMeeting
                      ? `${formatTime(meeting.start_time)} – ${formatTime(
                          meeting.end_time,
                        )} · ${meeting.title}`
                      : "La próxima junta aparecerá aquí cuando se convocque."
                  }
                  footer={
                    hasMeeting ? (
                      <Link
                        className={styles.cta}
                        to={`/meetings/${meeting.id_meeting}`}
                      >
                        Ver Convocatoria y Votar
                        <ArrowIcon width={16} height={16} />
                      </Link>
                    ) : (
                      <Button variant="primary" fullWidth disabled>
                        Ver Convocatoria y Votar
                        <ArrowIcon width={16} height={16} />
                      </Button>
                    )
                  }
                >
                  {listMeeting ? (
                    <dl className={styles.stats}>
                      <div className={styles.stat}>
                        <dt>Convocatoria</dt>
                        <dd>
                          {listMeeting.type === "EXTRAORDINARY"
                            ? "Extraordinaria"
                            : "Ordinaria"}
                        </dd>
                      </div>
                      <div className={styles.stat}>
                        <dt>Orden del día</dt>
                        <dd className={styles.quorum}>
                          {listMeeting.agenda ? "Publicado" : "Sin publicar"}
                        </dd>
                      </div>
                    </dl>
                  ) : null}
                </StatCard>

                {/* Incidencias: conteo real + incidencias recientes. */}
                <StatCard
                  className={styles.widget}
                  icon={<IssuesIcon width={16} height={16} />}
                  label="Tus Incidencias"
                  badge={
                    count === null ? (
                      <Badge variant="neutral">Sin recuento</Badge>
                    ) : isClear ? (
                      <Badge variant="success" dot>
                        Sin abiertas
                      </Badge>
                    ) : (
                      <Badge variant="info" dot>
                        {count} en seguimiento
                      </Badge>
                    )
                  }
                  value={
                    count === null ? "Sin datos" : isClear ? "Todo al día" : "En resolución"
                  }
                  context={
                    count === null
                      ? "El resumen no incluye incidencias abiertas."
                      : isClear
                        ? "No tienes incidencias abiertas en este momento."
                        : "Operativa técnica en marcha"
                  }
                  footer={
                    <Link className={styles.cta} to="/issues">
                      <PlusIcon width={16} height={16} />
                      Reportar Incidencia
                    </Link>
                  }
                >
                  {recentIssues.length === 0 ? null : (
                    <ul className={styles.list}>
                      {recentIssues.slice(0, 3).map((issue) => (
                        <ListRow
                          key={issue.id_issue}
                          lead={
                            <span
                              className={`${styles.dot} ${
                                issue.status === "RESOLVED"
                                  ? styles.dotEmerald
                                  : styles.dotBlue
                              }`}
                              aria-hidden="true"
                            />
                          }
                          title={issue.title}
                          trailing={
                            <span className={styles.issueStatus}>
                              {getIssueStatusLabel(issue.status)}
                            </span>
                          }
                        />
                      ))}
                    </ul>
                  )}
                </StatCard>

                {/* Reserva: próxima reserva real del resumen. */}
                <StatCard
                  className={`${styles.widget} ${styles.widgetEmerald}`}
                  icon={<KeyIcon width={16} height={16} />}
                  label="Club • Reserva Activa"
                  badge={
                    <Badge variant={hasBooking ? "success" : "neutral"} dot>
                      {hasBooking ? "Confirmada" : "Sin reserva"}
                    </Badge>
                  }
                  value={hasBooking ? booking.space_name : "Sin reserva activa"}
                  context={
                    hasBooking
                      ? `${formatDate(booking.booking_date)} · ${formatTime(
                          booking.start_time,
                        )} – ${formatTime(booking.end_time)}`
                      : "Reserva un espacio comunitario cuando quieras."
                  }
                  footer={
                    <Link className={styles.cta} to="/bookings">
                      <KeyIcon width={16} height={16} />
                      Ver mis reservas
                    </Link>
                  }
                >
                  {hasBooking ? (
                    <div className={styles.pin}>
                      <span className={styles.pinInfo}>
                        <span className={styles.pinLabel}>
                          Estado de la reserva
                        </span>
                        <span className={styles.pinStatus}>
                          {getBookingStatusLabel(booking.status)}
                        </span>
                      </span>
                      <span className={styles.pinIcon} aria-hidden="true">
                        <ShieldIcon width={20} height={20} />
                      </span>
                    </div>
                  ) : null}
                </StatCard>

                {/* Finanzas: sin endpoint en MVP (FE-09 pagos). */}
                <StatCard
                  className={styles.widget}
                  icon={<LockIcon width={16} height={16} />}
                  label="Finanzas Comunidad"
                  badge={<Badge variant="info">Mensualidad</Badge>}
                  value="85,00 €"
                  context="Próximo cargo: 01 de Diciembre"
                  footer={
                    <Button variant="secondary" fullWidth>
                      Balance de cuentas
                      <ChevronRightIcon width={16} height={16} />
                    </Button>
                  }
                >
                  <Badge variant="success" dot>
                    Domiciliada
                  </Badge>
                  <div className={styles.reserve}>
                    <div className={styles.reserveRow}>
                      <span>Fondo de Reserva:</span>
                      <span className={styles.reserveValue}>32.450,00 €</span>
                    </div>
                    <ProgressBar
                      value={82}
                      label="Fondo de reserva: 82% del objetivo anual"
                    />
                    <div className={styles.reserveRow}>
                      <span>Objetivo Anual</span>
                      <span className={styles.reservePercent}>
                        82% cubierto
                      </span>
                    </div>
                  </div>
                </StatCard>
              </div>
            </section>
          );
        }}
      </AsyncState>

      {/* ---------- Rejilla 7/5: columnas fijas ---------- */}
      <div className={styles.grid}>
        {/* Columna izquierda: aviso, votación, actividad y métricas. */}
        <div className={styles.column}>
          {/* Aviso: urgencias reales de la comunidad (o su ausencia). */}
          {panelData ? (
            urgentTotal > 0 ? (
              <Alert
                variant="danger"
                role="none"
                title={`Incidencias urgentes: ${urgentTotal}`}
                className={styles.notice}
              >
                <p className={styles.validity}>
                  Prioridad urgente · requieren atención
                </p>
                <p className={styles.noticeTitle}>
                  {urgentIssues[0]?.title ?? "Incidencia urgente abierta"}
                </p>
                <p className={styles.noticeText}>
                  {urgentTotal === 1
                    ? "Hay una incidencia urgente abierta en tu comunidad."
                    : `Hay ${urgentTotal} incidencias urgentes abiertas en tu comunidad.`}
                </p>
                <Link
                  className={styles.attachment}
                  to="/issues?priority=URGENT"
                >
                  <FileIcon width={16} height={16} />
                  <span className={styles.fileName}>
                    Ver incidencias urgentes
                  </span>
                </Link>
              </Alert>
            ) : (
              <Alert
                variant="success"
                role="none"
                title="Sin incidencias urgentes"
                className={styles.notice}
              >
                <p className={styles.noticeText}>
                  Ninguna incidencia con prioridad urgente abierta en tu
                  comunidad.
                </p>
              </Alert>
            )
          ) : null}

          {/* Votación: la votación real de la próxima junta. */}
          <Card
            className={styles.vote}
            titleAs="h2"
            titleClassName={styles.kicker}
            title={
              <>
                <span className={styles.live} aria-hidden="true" />
                {vote
                  ? `Votación • ${listMeeting?.title ?? "Próxima junta"}`
                  : "Votaciones de la comunidad"}
              </>
            }
            meta={
              vote ? (
                <Badge
                  variant={vote.status === "OPEN" ? "success" : "neutral"}
                  dot
                >
                  {getVoteStatusLabel(vote.status)}
                </Badge>
              ) : (
                <Badge variant="neutral">Sin votaciones</Badge>
              )
            }
            divider
            footer={
              vote && listMeeting ? (
                <div className={styles.voteActions}>
                  <Button
                    variant="primary"
                    className={styles.action}
                    onClick={() => navigate(`/meetings/${listMeeting.id_meeting}`)}
                  >
                    <VoteIcon width={16} height={16} />
                    Ver junta y votar
                  </Button>
                </div>
              ) : null
            }
          >
            {vote ? (
              <>
                <h3 className={styles.voteTitle}>{vote.title}</h3>
                <p className={styles.text}>
                  {vote.description ||
                    "Sin descripción publicada para esta votación."}
                </p>
                {voteResults ? (
                  <div className={styles.telemetry}>
                    <div className={styles.telemetryHead}>
                      <span className={styles.trendLabel}>
                        Recuento oficial
                        <span className={styles.trendVotes}>
                          ({voteResults.total_responses} de{" "}
                          {voteResults.census} votantes)
                        </span>
                      </span>
                      <span className={styles.trendValue}>
                        {voteResults.total_responses > 0
                          ? `${Math.round(
                              (voteResults.results.AGREE /
                                voteResults.total_responses) *
                                100,
                            )}% a favor`
                          : "Sin votos"}
                      </span>
                    </div>
                    <ProgressBar
                      segments={[
                        {
                          value:
                            voteResults.total_responses > 0
                              ? Math.round(
                                  (voteResults.results.AGREE /
                                    voteResults.total_responses) *
                                    100,
                                )
                              : 0,
                          variant: "success",
                        },
                        {
                          value:
                            voteResults.total_responses > 0
                              ? 100 -
                                Math.round(
                                  (voteResults.results.AGREE /
                                    voteResults.total_responses) *
                                    100,
                                )
                              : 100,
                          variant: "danger",
                        },
                      ]}
                      label={`Recuento: ${voteResults.results.AGREE} a favor, ${
                        voteResults.results.DISAGREE + voteResults.results.NULL
                      } en contra o abstenciones`}
                    />
                    <div className={styles.legend}>
                      <span className={styles.legendItem}>
                        <span className={styles.dotFor} aria-hidden="true" />
                        {voteResults.results.AGREE} votos positivos
                      </span>
                      <span className={styles.legendItem}>
                        <span className={styles.dotAgainst} aria-hidden="true" />
                        {voteResults.results.DISAGREE +
                          voteResults.results.NULL}{" "}
                        abstenciones / en contra
                      </span>
                    </div>
                  </div>
                ) : (
                  <div className={styles.telemetry}>
                    <div className={styles.telemetryHead}>
                      <span className={styles.trendLabel}>
                        Cierre de la votación
                      </span>
                      <span className={styles.trendValue}>
                        {vote.closes_at
                          ? formatDateTime(vote.closes_at)
                          : "Sin fecha"}
                      </span>
                    </div>
                    <p className={styles.text}>
                      {vote.status === "OPEN"
                        ? "El recuento se publicará cuando la votación se cierre."
                        : "La votación está cerrada."}
                    </p>
                  </div>
                )}
              </>
            ) : (
              <p className={styles.text}>
                {panelData
                  ? "No hay votaciones en las próximas juntas de tu comunidad."
                  : "Cargando votaciones…"}
              </p>
            )}
          </Card>

          {/* Bitácora: incidencias y reservas recientes. */}
          <Card
            className={styles.activity}
            titleAs="h2"
            title="Registro de Actividad Comunitaria"
            meta={
              panelData
                ? activityItems.length > 0
                  ? `${activityItems.length} novedades`
                  : "Sin novedades"
                : "Cargando…"
            }
            divider
          >
            {activityItems.length > 0 ? (
              <ul className={styles.activityList}>
                {activityItems.map((item) => {
                  const ItemIcon = item.icon;
                  return (
                    <ListRow
                      key={item.key}
                      lead={
                        <span
                          className={`${styles.icon} ${
                            item.alt ? styles.iconAlt : ""
                          }`}
                          aria-hidden="true"
                        >
                          <ItemIcon width={16} height={16} />
                        </span>
                      }
                      title={item.title}
                      meta={item.meta}
                      trailing={getRelativeTimeLabel(item.at)}
                    />
                  );
                })}
              </ul>
            ) : (
              <p className={styles.text}>
                {panelData
                  ? "Todavía no hay actividad reciente."
                  : "Cargando actividad…"}
              </p>
            )}
          </Card>

          {metrics && (members || issueCounts || bookingCounts) ? (
            <section
              className={styles.metrics}
              aria-labelledby="community-metrics-title"
            >
              <h2 id="community-metrics-title">Comunidad</h2>
              <div className={styles.metricsGrid}>
                {members ? (
                  <Card title="Miembros activos">
                    <p className={styles.total}>{members.total}</p>
                    <ul className={styles.counts}>
                      {Object.entries(members.by_role ?? {}).map(([r, n]) => (
                        <li key={r}>
                          {getRoleLabel(r) ?? r}: {n}
                        </li>
                      ))}
                    </ul>
                  </Card>
                ) : null}
                {issueCounts ? (
                  <Card title="Incidencias por estado">
                    <ul className={styles.counts}>
                      {Object.entries(issueCounts).map(([s, n]) => (
                        <li key={s}>{getIssueStatusLabel(s)}: {n}</li>
                      ))}
                    </ul>
                  </Card>
                ) : null}
                {bookingCounts ? (
                  <Card title="Reservas por estado">
                    <ul className={styles.counts}>
                      {Object.entries(bookingCounts).map(([s, n]) => (
                        <li key={s}>{getBookingStatusLabel(s)}: {n}</li>
                      ))}
                    </ul>
                  </Card>
                ) : null}
              </div>
            </section>
          ) : null}
        </div>

        {/* Columna derecha: contactos, calendario y eficiencia. */}
        <div className={styles.column}>
          {/* Contactos: datos fijos (la API no expone contactos). */}
          <Card
            className={styles.contacts}
            titleAs="h2"
            title={
              <>
                <PhoneIcon width={18} height={18} className={styles.headIcon} />
                Contactos y Urgencias 24h
              </>
            }
            meta={<span className={styles.contactLive} aria-hidden="true" />}
          >
            <p className={styles.contactsLead}>
              Acceso directo a conserjería y contratos de mantenimiento
              crítico.
            </p>
            <ul className={styles.contactList}>
              {CONTACTS.map((contact) => (
                <ListRow
                  key={contact.id}
                  lead={
                    <span className={styles.contactIcon} aria-hidden="true">
                      <contact.icon width={18} height={18} />
                    </span>
                  }
                  title={contact.name}
                  meta={contact.meta}
                  trailing={
                    <a
                      className={styles.call}
                      href={`tel:${contact.phone}`}
                      aria-label={`Llamar a ${contact.name}`}
                    >
                      <PhoneIcon width={16} height={16} />
                    </a>
                  }
                />
              ))}
            </ul>
          </Card>

          {/* Calendario: próximas juntas + próximas reservas. */}
          <Card
            className={styles.calendar}
            titleAs="h2"
            title={
              <>
                <CalendarIcon width={18} height={18} className={styles.headIcon} />
                Calendario Vecinal
              </>
            }
            meta={
              calendarEvents.length > 0
                ? `${MONTHS[dateParts(calendarEvents[0].date).month]} ${
                    dateParts(calendarEvents[0].date).year
                  }`
                : "Sin eventos"
            }
            divider
            footer={
              <Button
                variant="secondary"
                fullWidth
                onClick={() => navigate("/meetings")}
              >
                <SyncIcon width={16} height={16} />
                Ver todas las juntas
              </Button>
            }
          >
            {calendarEvents.length > 0 ? (
              <ol className={styles.events}>
                {calendarEvents.map((event) => {
                  const parts = dateParts(event.date);
                  return (
                    <ListRow
                      key={event.key}
                      className={
                        event.highlight ? styles.eventHighlight : styles.event
                      }
                      lead={
                        <span className={styles.date} aria-hidden="true">
                          <span className={styles.dow}>{parts.dow}</span>
                          <span
                            className={
                              event.highlight ? styles.dayHighlight : styles.day
                            }
                          >
                            {parts.day}
                          </span>
                        </span>
                      }
                      title={event.title}
                      meta={
                        event.highlight ? (
                          <span className={styles.eventMetaHi}>
                            {event.meta}
                          </span>
                        ) : (
                          event.meta
                        )
                      }
                    />
                  );
                })}
              </ol>
            ) : (
              <p className={styles.text}>
                {panelData
                  ? "Sin juntas ni reservas próximas."
                  : "Cargando calendario…"}
              </p>
            )}
          </Card>

          {/* Eficiencia: dato fijo del certificado (sin endpoint). */}
          <Card
            className={styles.energy}
            titleAs="h2"
            titleClassName={styles.energyTitle}
            title={
              <>
                <span className={styles.energyIcon} aria-hidden="true">
                  <LeafIcon width={18} height={18} />
                </span>
                Eficiencia Energética
              </>
            }
            meta={<ChevronRightIcon width={18} height={18} />}
          >
            <p className={styles.energyMeta}>Categoría B • Certificado 2022</p>
          </Card>
        </div>
      </div>
    </div>
  );
}
