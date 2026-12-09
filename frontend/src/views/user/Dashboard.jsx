import { useEffect } from "react";
import { Link } from "react-router-dom";
import { getSummary } from "../../api/dashboardApi.js";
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
import QrIcon from "../../assets/qr.svg?react";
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
  formatTime,
  getBookingStatusLabel,
  getIssueStatusLabel,
  getRoleLabel,
} from "../../utils/formatters.js";
import styles from "./Dashboard.module.css";

/* ============================================================
   Datos hardcodeados
   ============================================================ */

/**
 * Incidencias mockeadas del widget.
 * Desaparecen cuando el usuario no tiene incidencias abiertas.
 *
 * @type {Array<{id: number, title: string, status: string,
 *   tone: 'blue'|'emerald'}>}
 */
const MOCK_ISSUES = [
  { id: 1, title: "Ascensor Portal 3", status: "Técnico en camino", tone: "blue" },
  { id: 2, title: "Riego Jardín Norte", status: "Asignada", tone: "emerald" },
];

/**
 * Contactos: conserjería, ascensores y seguros
 *
 * `icon` es el componente SVG importado de `src/assets/`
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

/**
 * Calendario vecinal mock: próximos hitos de la comunidad.
 *
 * @type {Array<{id: string, dow: string, day: string, title: string,
 *   meta: string, highlight: boolean}>}
 */
const EVENTS = [
  {
    id: "boiler",
    dow: "VIE",
    day: "11",
    title: "Mantenimiento de Calderas",
    meta: "09:00 - 14:00 • Todo el complejo",
    highlight: false,
  },
  {
    id: "meeting",
    dow: "LUN",
    day: "14",
    title: "Junta General Ordinaria",
    meta: "19:30h • Sala Social • Presencial + Zoom",
    highlight: true,
  },
  {
    id: "pruning",
    dow: "VIE",
    day: "18",
    title: "Poda de Arbolado de Altura",
    meta: "Zonas ajardinadas norte y perímetro piscina",
    highlight: false,
  },
  {
    id: "fee",
    dow: "LUN",
    day: "04",
    title: "Cobro Cuota Mensual Enero",
    meta: "Cargo bancario habitual (85,00 €)",
    highlight: false,
  },
];

/* ============================================================
   Helpers de datos (no son componentes: devuelven datos)
   ============================================================ */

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
 * 7/5 con las dos columnas fijas siempre visibles.
 *
 * @returns {JSX.Element} Sección de inicio con un único `h1`.
 */
export default function Dashboard() {
  useDocumentTitle("Inicio");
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

  // Derivados de sesión y resumen.
  const communityName = community?.name ?? membership?.name ?? null;
  const roleLabel = getRoleLabel(role);
  const kpis = data?.summary?.kpis ?? null;
  const metrics = selectMetrics(kpis, hasRole("PRESIDENT"));
  const pendingVotes =
    typeof kpis?.pending_votes === "number" ? kpis.pending_votes : null;
  const hasPending = typeof pendingVotes === "number" && pendingVotes > 0;
  const members = metrics?.active_members ?? null;
  const issueCounts = metrics?.issues_by_status ?? null;
  const bookingCounts = metrics?.bookings_by_status ?? null;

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
            <span className={styles.unit}>Portal 3 • 3º B • Esc. Izq</span>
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
          const meeting = rowKpis?.next_meeting ?? null;
          const booking = rowKpis?.next_booking ?? null;
          const openIssues =
            typeof rowKpis?.open_issues === "number"
              ? rowKpis.open_issues
              : null;
          const hasMeeting = Boolean(meeting);
          const hasBooking = Boolean(booking);
          const count = typeof openIssues === "number" ? openIssues : 2;
          const isClear = count === 0;
          return (
            <section className={styles.row} aria-labelledby="kpi-row-title">
              <h2 id="kpi-row-title" className="sr-only">
                Indicadores
              </h2>
              <div className={styles.kpiGrid}>
                {/* Convocatoria: próxima junta real + quórum duros. */}
                <StatCard
                  className={styles.widget}
                  icon={<MeetingsIcon width={16} height={16} />}
                  label="Convocatoria Oficial"
                  badge={
                    <Badge variant={hasMeeting ? "success" : "neutral"} dot>
                      {hasMeeting ? "Asistencia OK" : "Sin convocatoria"}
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
                    <Button variant="primary" fullWidth disabled={!hasMeeting}>
                      Ver Convocatoria y Votar
                      <ArrowIcon width={16} height={16} />
                    </Button>
                  }
                >
                  {hasMeeting ? (
                    <dl className={styles.stats}>
                      <div className={styles.stat}>
                        <dt>Orden del día</dt>
                        <dd>5 puntos</dd>
                      </div>
                      <div className={styles.stat}>
                        <dt>Quórum est.</dt>
                        <dd className={styles.quorum}>78% legal</dd>
                      </div>
                    </dl>
                  ) : null}
                </StatCard>

                {/* Incidencias: conteo real + filas mock + CTA. */}
                <StatCard
                  className={styles.widget}
                  icon={<IssuesIcon width={16} height={16} />}
                  label="Tus Incidencias"
                  badge={
                    isClear ? (
                      <Badge variant="success" dot>
                        Sin abiertas
                      </Badge>
                    ) : (
                      <Badge variant="info" dot>
                        {count} en seguimiento
                      </Badge>
                    )
                  }
                  value={isClear ? "Todo al día" : "En resolución"}
                  context={
                    isClear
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
                  {isClear ? null : (
                    <ul className={styles.list}>
                      {MOCK_ISSUES.map((issue) => (
                        <ListRow
                          key={issue.id}
                          lead={
                            <span
                              className={`${styles.dot} ${issue.tone === "emerald" ? styles.dotEmerald : styles.dotBlue}`}
                              aria-hidden="true"
                            />
                          }
                          title={issue.title}
                          trailing={
                            <span className={styles.issueStatus}>
                              {issue.status}
                            </span>
                          }
                        />
                      ))}
                    </ul>
                  )}
                </StatCard>

                {/* Reserva: próxima reserva real + PIN hardcodeado. */}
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
                    <>
                      <Button
                        variant="secondary"
                        className={styles.action}
                        disabled={!hasBooking}
                      >
                        <KeyIcon width={16} height={16} />
                        Pase
                      </Button>
                      <Button
                        variant="ghost"
                        className={styles.action}
                        disabled={!hasBooking}
                      >
                        Cancelar
                      </Button>
                    </>
                  }
                >
                  {hasBooking ? (
                    <div className={styles.pin}>
                      <span className={styles.pinInfo}>
                        <span className={styles.pinLabel}>
                          PIN Acceso Domótico
                        </span>
                        <span className={styles.pinValue}>#4891</span>
                      </span>
                      <span className={styles.pinIcon} aria-hidden="true">
                        <QrIcon width={20} height={20} />
                      </span>
                    </div>
                  ) : null}
                </StatCard>

                {/* Finanzas: 100 % hardcodeado. */}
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
          <Alert
            variant="danger"
            role="none"
            title="Aviso Urgente"
            className={styles.notice}
          >
            <p className={styles.validity}>
              Válido: Jueves 11 Dic • 08:00 - 14:00
            </p>
            <p className={styles.noticeTitle}>
              Mantenimiento preventivo y limpieza de caldera comunitaria este
              jueves
            </p>
            <p className={styles.noticeText}>
              Se producirá un corte temporal del suministro de agua caliente
              sanitaria entre las 09:30 y las 13:00. El servicio de calefacción
              operará al 50% de su capacidad.
            </p>
            <Button variant="ghost" className={styles.attachment}>
              <FileIcon width={16} height={16} />
              <span className={styles.fileName}>
                Circular_Calderas_Dic2026.pdf
              </span>
            </Button>
          </Alert>

          <Card
            className={styles.vote}
            titleAs="h2"
            titleClassName={styles.kicker}
            title={
              <>
                <span className={styles.live} aria-hidden="true" />
                Sondeo Previo Activo • Junta Extraordinaria
              </>
            }
            meta={
              <Badge variant="success" dot>
                {hasPending
                  ? `${pendingVotes} votaciones pendientes`
                  : "Abierto hasta 15 Dic"}
              </Badge>
            }
            divider
            footer={
              <div className={styles.voteActions}>
                <Button variant="primary" className={styles.action}>
                  <VoteIcon width={16} height={16} />
                  Emitir Intención de Voto
                </Button>
                <Button variant="secondary" className={styles.action}>
                  <FileIcon width={16} height={16} />
                  Ver Proyecto y Presupuestos
                </Button>
              </div>
            }
          >
            <h3 className={styles.voteTitle}>
              Instalación de paneles solares fotovoltaicos en azotea
            </h3>
            <p className={styles.text}>
              Plan de amortización a 4 años con subvención NextGen aprobada. Se
              proyecta un ahorro estimado del 42% en el gasto eléctrico de
              zonas comunes, bombas de calor y ascensores.
            </p>
            <div className={styles.telemetry}>
              <div className={styles.telemetryHead}>
                <span className={styles.trendLabel}>
                  Tendencia Vecinal Actual
                  <span className={styles.trendVotes}>
                    (94 de 128 propietarios han opinado)
                  </span>
                </span>
                <span className={styles.trendValue}>88% a favor</span>
              </div>
              <ProgressBar
                segments={[
                  { value: 88, variant: "success" },
                  { value: 12, variant: "danger" },
                ]}
                label="Tendencia vecinal: 88% a favor, 12% en contra o abstenciones"
              />
              <div className={styles.legend}>
                <span className={styles.legendItem}>
                  <span className={styles.dotFor} aria-hidden="true" />
                  83 votos positivos
                </span>
                <span className={styles.legendItem}>
                  <span className={styles.dotAgainst} aria-hidden="true" />
                  11 abstenciones / en contra
                </span>
              </div>
            </div>
          </Card>

          <Card
            className={styles.activity}
            titleAs="h2"
            title="Registro de Actividad Comunitaria"
            meta="Actualizado hace 14 min"
            divider
          >
            <ul className={styles.activityList}>
              <ListRow
                lead={
                  <span className={styles.icon} aria-hidden="true">
                    <SyncIcon width={16} height={16} />
                  </span>
                }
                title="Limpieza extraordinaria garaje - Planta -1"
                meta="Empresa Limpiezas Sol • Completado"
                trailing="Hoy 11:30"
              />
              <ListRow
                lead={
                  <span
                    className={`${styles.icon} ${styles.iconAlt}`}
                    aria-hidden="true"
                  >
                    <KeyIcon width={16} height={16} />
                  </span>
                }
                title="Revisión mecánica de la puerta de carruajes"
                meta="Cerrajería Central • En orden"
                trailing="Ayer 17:45"
              />
            </ul>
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

          <Card
            className={styles.calendar}
            titleAs="h2"
            title={
              <>
                <CalendarIcon width={18} height={18} className={styles.headIcon} />
                Calendario Vecinal
              </>
            }
            meta="Diciembre 2026"
            divider
            footer={
              <Button variant="secondary" fullWidth>
                <SyncIcon width={16} height={16} />
                Sincronizar con Apple / Google Calendar
              </Button>
            }
          >
            <ol className={styles.events}>
              {EVENTS.map((event) => (
                <ListRow
                  key={event.id}
                  className={
                    event.highlight ? styles.eventHighlight : styles.event
                  }
                  lead={
                    <span className={styles.date} aria-hidden="true">
                      <span className={styles.dow}>{event.dow}</span>
                      <span
                        className={
                          event.highlight ? styles.dayHighlight : styles.day
                        }
                      >
                        {event.day}
                      </span>
                    </span>
                  }
                  title={event.title}
                  meta={
                    event.highlight ? (
                      <span className={styles.eventMetaHi}>{event.meta}</span>
                    ) : (
                      event.meta
                    )
                  }
                />
              ))}
            </ol>
          </Card>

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
