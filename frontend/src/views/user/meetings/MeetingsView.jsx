import { useCallback, useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { changeMeetingStatus, getMeetings } from "../../../api/meetingsApi.js";
import ArrowIcon from "../../../assets/arrow.svg?react";
import CalendarIcon from "../../../assets/calendar.svg?react";
import FileIcon from "../../../assets/file.svg?react";
import HomeIcon from "../../../assets/home.svg?react";
import ListIcon from "../../../assets/list.svg?react";
import MailIcon from "../../../assets/mail.svg?react";
import PhoneIcon from "../../../assets/phone.svg?react";
import PlusIcon from "../../../assets/plus.svg?react";
import ShieldIcon from "../../../assets/shield.svg?react";
import VoteIcon from "../../../assets/vote.svg?react";
import AsyncState from "../../../components/states/AsyncState.jsx";
import Card from "../../../components/ui/Card.jsx";
import ConfirmDialog from "../../../components/ui/ConfirmDialog.jsx";
import EmptyState from "../../../components/ui/EmptyState.jsx";
import Pagination from "../../../components/ui/Pagination.jsx";
import SortControl from "../../../components/ui/SortControl.jsx";
import { useApi } from "../../../hooks/useApi.jsx";
import { useAuth } from "../../../hooks/useAuth.jsx";
import { useDocumentTitle } from "../../../hooks/useDocumentTitle.jsx";
import { useUiStore } from "../../../stores/uiStore.js";
import {
  selectMembership,
  useCommunityStore,
} from "../../../stores/communityStore.js";
import {
  formatDate,
  formatTime,
  getMeetingStateLabel,
  getRoleLabel,
  toLocalSchedule,
} from "../../../utils/formatters.js";
import { ROLES } from "../../../utils/permissions.js";
import styles from "./MeetingsView.module.css";

/** Tamaño de página por defecto mientras la URL no lo indique. */
const DEFAULT_LIMIT = 20;

/** Estados admitidos como filtro en la URL (lista blanca del backend). */
const MEETING_STATES = Object.freeze([
  "SCHEDULED",
  "IN_PROGRESS",
  "COMPLETED",
  "CANCELLED",
]);

/**
 * Segmentos del control de navegación.
 */
const STATE_TABS = Object.freeze([
  {
    value: "",
    label: "Próxima Junta & Votaciones Telemáticas",
    icon: VoteIcon,
  },
  {
    value: "SCHEDULED",
    label: "Convocatorias Programadas",
    icon: CalendarIcon,
  },
  {
    value: "COMPLETED",
    label: "Histórico de Actas y Acuerdos",
    icon: FileIcon,
  },
]);

/** Criterios de ordenación del listado (el activo vive en la URL). */
const SORT_PRESETS = Object.freeze([
  { value: "date", label: "Fecha", sort: "date", defaultOrder: "asc" },
  {
    value: "recent",
    label: "Más recientes",
    sort: "created_at",
    defaultOrder: "desc",
  },
  {
    value: "start",
    label: "Fecha y hora de inicio",
    sort: "start",
    defaultOrder: "asc",
  },
]);

/** Lista blanca de criterios admitidos en la URL. */
const SORT_VALUES = Object.freeze(SORT_PRESETS.map((preset) => preset.value));

/**
 * Cabecera del listado de juntas.
 *
 * @param {Object} props
 * @param {number|null} props.communityId - Comunidad activa.
 * @param {boolean} props.hasInProgress - ¿Hay junta en curso?
 * @param {boolean} props.hasScheduled - ¿Hay junta programada?
 * @param {string|null} [props.housing] - Vivienda de la membresía.
 * @param {boolean} props.canCreate - ¿Puede convocar (presidente)?
 * @returns {JSX.Element} Cabecera con un único `h1`.
 */
function MeetingsHeader({
  communityId,
  hasInProgress,
  hasScheduled,
  housing,
  canCreate,
}) {
  const statusPill = hasInProgress ? (
    <span className={styles["status-pill"]}>
      <span className={styles["status-dot"]} aria-hidden="true" />
      Junta en curso
    </span>
  ) : hasScheduled ? (
    <span className={styles["status-pill"]}>
      <span className={styles["status-dot"]} aria-hidden="true" />
      Convocatoria en curso
    </span>
  ) : null;

  const housingPill = housing ? (
    <span className={styles["id-pill"]}>
      <HomeIcon aria-hidden="true" />
      {`Vivienda: ${housing}`}
    </span>
  ) : null;

  return (
    <header className={styles.header}>
      <div className={styles["header-text"]}>
        <p className={styles.eyebrow}>
          <span className={styles["eyebrow-label"]}>
            Gobernanza y participación
          </span>
          {communityId ? (
            <>
              <span className={styles["eyebrow-dot"]} aria-hidden="true" />
              <span className={styles["eyebrow-code"]}>
                COMUNIDAD: #{communityId}
              </span>
            </>
          ) : null}
        </p>
        <h1 id="meetings-title" className={styles.title}>
          Juntas
        </h1>
        <p className={styles.lead}>
          Convocatorias de juntas y asistencia de tu comunidad.
        </p>
      </div>
      <div className={styles["header-side"]}>
        {statusPill || housingPill ? (
          <div className={styles.pills}>
            {statusPill}
            {housingPill}
          </div>
        ) : null}
        {canCreate ? (
          <Link className={styles.action} to="/meetings/new">
            <PlusIcon />
            Convocar junta
          </Link>
        ) : null}
      </div>
    </header>
  );
}

/**
 * Tabs de vidrio.
 *
 * @param {Object} props
 * @param {string} props.status - Filtro activo (`""` = todos).
 * @param {{value: string, label: string, icon: Function}[]} props.tabs Segmentos a mostrar (valor, etiqueta e icono).
 * @param {(value: string) => void} props.onSelect - Cambio de pestaña.
 * @returns {JSX.Element} Barra de navegación segmentada.
 */
function MeetingsTabs({ status, tabs, onSelect }) {
  return (
    <nav className={styles["tab-bar"]} aria-label="Secciones de juntas">
      <div className={styles.tabs} role="group" aria-label="Filtrar por estado">
        {tabs.map((tab) => {
          const pressed = status === tab.value;
          const Icon = tab.icon;
          return (
            <button
              key={tab.value || "all"}
              type="button"
              className={`${styles.tab} ${
                pressed ? styles["tab--active"] : ""
              }`}
              aria-pressed={pressed}
              onClick={() => {
                // Repetir la pestaña activa no reconsulta.
                if (pressed) return;
                onSelect(tab.value);
              }}
            >
              <Icon aria-hidden="true" />
              <span>{tab.label}</span>
              {pressed ? (
                <span className={styles["tab-dot"]} aria-hidden="true" />
              ) : null}
            </button>
          );
        })}
      </div>
    </nav>
  );
}

/**
 * Hero de la próxima convocatoria.
 *
 * @param {Object} props
 * @param {object|null} props.meeting - Junta programada o en curso.
 * @returns {JSX.Element|null} Hero o `null` sin junta upcoming.
 */
function ConvocatoriaHero({ meeting }) {
  if (!meeting) return null;

  const schedule = meeting.end_time
    ? `${formatTime(meeting.start_time)} – ${formatTime(meeting.end_time)}`
    : formatTime(meeting.start_time);

  return (
    <section className={styles.hero} aria-labelledby="hero-title">
                {/* Decoración: blob degradado en la esquina (círculo desenfocado azul/índigo, `pointer-events-none`). */}
      <div className={styles.blob} aria-hidden="true" />

      {/* Fila de metadatos: chip azul + chip de estado | código mono */}
      <div className={styles.tags}>
        <div className={styles["tag-group"]}>
          <span className={styles["tag-blue"]}>
            {`Convocatoria Nº ${meeting.id_meeting}`}
          </span>
          <span
            className={`${styles["tag-chip"]} ${
              styles[`tag-chip--${meeting.state.toLowerCase()}`] ?? ""
            }`}
          >
            {getMeetingStateLabel(meeting.state)}
          </span>
        </div>
        <span className={styles["tag-code"]}>
          <ShieldIcon aria-hidden="true" />
          {`Emitida ${formatDate(meeting.created_at)}`}
        </span>
      </div>

      {/* Especificaciones: título + fecha/horario + orden del día */}
      <div className={styles.specs}>
        <div className={styles["specs-main"]}>
          <h2 id="hero-title" className={styles["hero-title"]}>
            {meeting.title}
          </h2>
          <div className={styles["spec-rows"]}>
            <p className={`${styles.spec} ${styles["spec--strong"]}`}>
              <CalendarIcon aria-hidden="true" />
              <strong>{`${formatDate(meeting.date)} · ${schedule}`}</strong>
            </p>
            <p className={styles.spec}>
              <ListIcon aria-hidden="true" />
              <span className={styles.agenda}>
                {meeting.agenda || "Sin orden del día publicado."}
              </span>
            </p>
          </div>
        </div>
      </div>

                {/* Franja de acceso (strip de transmisión en directo): aquí, la entrada al detalle completo de la convocatoria. */}
      <div className={styles.strip}>
        <div className={styles["strip-info"]}>
          <span className={styles["strip-icon"]}>
            <VoteIcon aria-hidden="true" />
          </span>
          <div className={styles["strip-text"]}>
            <span className={styles["strip-title"]}>
              Orden del día, asistencia y votaciones
            </span>
            <span className={styles["strip-sub"]}>
              Consulta el detalle completo de la convocatoria en su página
            </span>
          </div>
        </div>
        <Link className={styles.action} to={`/meetings/${meeting.id_meeting}`}>
          Ver convocatoria
          <ArrowIcon aria-hidden="true" />
        </Link>
      </div>
    </section>
  );
}

/** Estados de junta → clase del número/chip de la tarjeta. */
const STATE_CLASS = Object.freeze({
  SCHEDULED: "scheduled",
  IN_PROGRESS: "in_progress",
  COMPLETED: "completed",
  CANCELLED: "cancelled",
});

/**
 * Tarjeta de convocatoria del listado
 *
 * @param {Object} props
 * @param {object} props.meeting - Junta del payload.
 * @param {number} props.index - Posición en la página (0-based).
 * @returns {JSX.Element} Tarjeta de la convocatoria.
 */
function MeetingCard({ meeting, index, onCancel }) {
  const schedule = meeting.end_time
    ? `${formatTime(meeting.start_time)} – ${formatTime(meeting.end_time)}`
    : formatTime(meeting.start_time);
  const stateClass = STATE_CLASS[meeting.state] ?? "scheduled";
  const hasMinutes = Boolean(meeting.minutes);

  return (
    <article className={styles.card}>
      <div className={styles.top}>
        <div className={styles["card-main"]}>
          {/* Caja numerada (01/02/03 en mono). */}
          <span
            className={`${styles.num} ${
              meeting.state === "COMPLETED" ? styles["num--completed"] : ""
            }`}
            aria-hidden="true"
          >
            {String(index + 1).padStart(2, "0")}
          </span>
          <div className={styles["card-text"]}>
            <div className={styles.kickerRow}>
              <span className={styles.kicker}>
                {`Convocatoria Nº ${meeting.id_meeting}`}
              </span>
              <span className={styles.dot} aria-hidden="true" />
              <span
                className={`${styles.state} ${styles[`state--${stateClass}`]}`}
              >
                {getMeetingStateLabel(meeting.state)}
              </span>
            </div>
            <h4 className={styles["card-title"]}>
              <Link
                className={styles.link}
                to={`/meetings/${meeting.id_meeting}`}
              >
                {meeting.title}
              </Link>
            </h4>
            <p className={styles.desc}>
              {meeting.agenda || "Sin orden del día publicado."}
            </p>
          </div>
        </div>

                    {/* Cápsula lateral (cápsula de documento PDF con acción): aquí, acceso al detalle con acta o horario. */}
        <Link
          className={styles.capsule}
          to={`/meetings/${meeting.id_meeting}`}
          aria-label={`Ver convocatoria: ${meeting.title}`}
        >
          {hasMinutes ? (
            <FileIcon
              aria-hidden="true"
              className={styles["capsule-icon--file"]}
            />
          ) : (
            <CalendarIcon aria-hidden="true" />
          )}
          <span className={styles["capsule-text"]}>
            <span className={styles["capsule-title"]}>
              {hasMinutes ? "Acta publicada" : formatDate(meeting.date)}
            </span>
            <span className={styles["capsule-sub"]}>
              {hasMinutes ? formatDate(meeting.date) : schedule}
            </span>
          </span>
          <ArrowIcon aria-hidden="true" className={styles["capsule-arrow"]} />
        </Link>
      </div>

                {/* Bloque de métricas (mini-dashboard slate con 3 columnas de datos reales). */}
      <div className={styles.metrics}>
        <div className={styles.metric}>
          <span className={styles["metric-label"]}>Fecha</span>
          <span className={styles["metric-value"]}>
            {formatDate(meeting.date)}
          </span>
          <span className={styles["metric-sub"]}>Fecha de la junta</span>
        </div>
        <div className={styles.metric}>
          <span className={styles["metric-label"]}>Horario</span>
          <span className={styles["metric-value"]}>{schedule}</span>
          <span className={styles["metric-sub"]}>Inicio y fin</span>
        </div>
        <div className={styles.metric}>
          <span className={styles["metric-label"]}>Acta</span>
          <span
            className={`${styles["metric-value"]} ${
              hasMinutes ? styles["metric-value--ok"] : ""
            }`}
          >
            {hasMinutes ? "Publicada" : "Pendiente"}
          </span>
          <span
            className={`${styles["metric-sub"]} ${
              hasMinutes ? styles["metric-sub--ok"] : ""
            }`}
          >
            {hasMinutes ? "Disponible en el detalle" : "Aún sin publicar"}
          </span>
        </div>
      </div>

                {/* Fila de acciones (nota a la izquierda + botones a la derecha): estado del acta + enlace al detalle. */}
      <div className={styles.actions}>
        <span
          className={`${styles.note} ${hasMinutes ? styles["note--ok"] : ""}`}
        >
          {hasMinutes ? (
            <FileIcon aria-hidden="true" />
          ) : (
            <CalendarIcon aria-hidden="true" />
          )}
          {hasMinutes
            ? `Acta disponible desde el ${formatDate(meeting.date)}`
            : "Sin acta publicada todavía"}
        </span>
        <div className={styles["actions-right"]}>
          {onCancel &&
          (meeting.state === "SCHEDULED" ||
            meeting.state === "IN_PROGRESS") ? (
            <button
              type="button"
              className={styles["card-cancel"]}
              onClick={() => onCancel(meeting)}
              aria-label={`Anular junta: ${meeting.title}`}
            >
              Anular junta
            </button>
          ) : null}
          <Link
            className={styles["card-action"]}
            to={`/meetings/${meeting.id_meeting}`}
          >
            Ver convocatoria
            <ArrowIcon aria-hidden="true" />
          </Link>
        </div>
      </div>
    </article>
  );
}

/**
 * Panel lateral del listado de juntas.
 *
 * @param {Object} props
 * @param {object[]} props.rows - Juntas de la página cargada.
 * @param {number} props.total - Total real de convocatorias.
 * @param {object|null} props.user - Usuario de la sesión.
 * @param {string} props.role - Rol actual (`NEIGHBOR`/`PRESIDENT`).
 * @returns {JSX.Element} Columna lateral con tres tarjetas.
 */
function MeetingsAside({ rows, total, user, role }) {
  const actas = rows.filter((m) => m.minutes);
  const stats = [
    {
      label: "Programadas",
      value: rows.filter((m) => m.state === "SCHEDULED").length,
    },
    {
      label: "En curso",
      value: rows.filter((m) => m.state === "IN_PROGRESS").length,
    },
    { label: "Celebradas", value: rows.filter((m) => m.state === "COMPLETED").length },
    {
      label: "Canceladas",
      value: rows.filter((m) => m.state === "CANCELLED").length,
    },
  ];

  const displayName = user?.name
    ? `${user.name} ${user.surname ?? ""}`.trim()
    : user?.email ?? "—";
  const initials = displayName
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => word.charAt(0).toUpperCase())
    .join("");

  return (
    <div className={styles.aside}>
                {/* Tarjeta 1: recuentos (Garantía Jurídica — kicker + icono, título, párrafo y caja slate de filas). */}
      <Card
        titleAs="h3"
        title={
          <span className={`${styles.kicker} ${styles["kicker--blue"]}`}>
            Resumen
          </span>
        }
        meta={<ShieldIcon aria-hidden="true" className={styles["kicker-icon"]} />}
      >
        <p className={styles["aside-title"]}>
          {`${total} ${total === 1 ? "convocatoria" : "convocatorias"}`}
        </p>
        <p className={styles["aside-lead"]}>
          Recuentos por estado de las juntas mostradas en esta página.
        </p>
        <dl className={styles.stats}>
          {stats.map((stat) => (
            <div key={stat.label} className={styles["stat-row"]}>
              <dt>{stat.label}</dt>
              <dd>{stat.value}</dd>
            </div>
          ))}
        </dl>
      </Card>

                {/* Tarjeta 2: actas (Actas & Circulares — icono + heading + meta, filas de documento y botón full-width). */}
      <Card
        titleAs="h3"
        title={
          <span className={styles["card-heading"]}>
            <FileIcon aria-hidden="true" />
            Actas publicadas
          </span>
        }
        meta={
          <span className={styles.meta}>{`${actas.length} en esta página`}</span>
        }
        footer={
          <Link className={styles["footer-action"]} to="/meetings?status=COMPLETED">
            Ver histórico de actas
            <ArrowIcon aria-hidden="true" />
          </Link>
        }
      >
        {actas.length ? (
          <ul className={styles["doc-list"]}>
            {actas.map((m) => (
              <li key={m.id_meeting}>
                <Link
                  className={styles["doc-link"]}
                  to={`/meetings/${m.id_meeting}`}
                >
                  <FileIcon aria-hidden="true" className={styles["doc-icon"]} />
                  <span className={styles["doc-text"]}>
                    <span className={styles["doc-title"]}>{m.title}</span>
                    <span className={styles["doc-sub"]}>
                      {`${formatDate(m.date)} · Acta publicada`}
                    </span>
                  </span>
                  <ArrowIcon aria-hidden="true" className={styles["doc-arrow"]} />
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className={styles.muted}>
            Sin actas publicadas en esta página.
          </p>
        )}
      </Card>

                {/* Tarjeta 3: identidad (Administración Colegiada — kicker + código, caja de avatar con iniciales, filas de contacto y botón full-width). */}
      {user ? (
        <Card
          titleAs="h3"
          title={<span className={styles.kicker}>Tu cuenta</span>}
          meta={
            user.id_user ? (
              <span className={styles.code}>{`#${user.id_user}`}</span>
            ) : null
          }
          footer={
            <Link className={styles["footer-action"]} to="/profile">
              Ver perfil
              <ArrowIcon aria-hidden="true" />
            </Link>
          }
        >
          <div className={styles["account-head"]}>
            <span className={styles.avatar} aria-hidden="true">
              {initials}
            </span>
            <div className={styles["account-id"]}>
              <span className={styles["account-name"]}>{displayName}</span>
              <span className={styles["account-role"]}>
                {getRoleLabel(role) ?? "—"}
              </span>
            </div>
          </div>
          <div className={styles["contact-rows"]}>
            <p className={styles["contact-row"]}>
              <HomeIcon aria-hidden="true" />
              <span>
                <span className={styles["contact-label"]}>Vivienda</span>
                <span className={styles["contact-value"]}>
                  {user.housing || "—"}
                </span>
              </span>
            </p>
            <p className={styles["contact-row"]}>
              <MailIcon aria-hidden="true" />
              <span>
                <span className={styles["contact-label"]}>Correo</span>
                <span className={styles["contact-value"]}>
                  {user.email || "—"}
                </span>
              </span>
            </p>
            {user.phone ? (
              <p className={styles["contact-row"]}>
                <PhoneIcon aria-hidden="true" />
                <span>
                  <span className={styles["contact-label"]}>Teléfono</span>
                  <span className={styles["contact-value"]}>{user.phone}</span>
                </span>
              </p>
            ) : null}
          </div>
        </Card>
      ) : null}
    </div>
  );
}

/**
 * Contenido del listado de juntas: rejilla
 *
 * @param {Object} props
 * @param {object} props.payload - Respuesta paginada del backend.
 * @param {boolean} props.loading - ¿Hay una consulta en vuelo?
 * @param {object|null} props.upcoming - Junta programada/en curso.
 * @param {object|null} props.user - Usuario de la sesión.
 * @param {string} props.role - Rol actual (`NEIGHBOR`/`PRESIDENT`).
 * @param {(page: number) => void} props.onPageChange - Cambio de página.
 * @param {(limit: number) => void} props.onLimitChange - Cambio de límite.
 * @returns {JSX.Element} Rejilla de contenido y panel lateral.
 */
function MeetingsList({
  payload,
  loading,
  upcoming,
  user,
  role,
  onCancel,
  onPageChange,
  onLimitChange,
  sort,
  order,
  onSortChange,
}) {
  // Estándar de fechas: las filas llegan en UTC; se convierten a hora local antes de pintar las tarjetas y el panel lateral (el hero ya venía convertido).
  const meetings = payload.meetings.map(toLocalSchedule);
  return (
    // Rejilla (xl: 8 + 4): contenido principal y panel lateral; en móvil se apila en una sola columna.
    <div className={styles.grid}>
      <div className={styles["main-col"]}>
        <ConvocatoriaHero meeting={upcoming} />

                    {/* Cabecera de sección (título + píldora de recuento + matiz a la derecha). */}
        <div className={styles["list-header"]}>
          <div className={styles["list-heading"]}>
            <h3 className={styles["list-title"]}>
              Convocatorias de la comunidad
            </h3>
            <span className={styles.chip}>
              {`${payload.total} ${
                payload.total === 1 ? "convocatoria" : "convocatorias"
              }`}
            </span>
          </div>
          {/* Orden del listado (criterio + inversión). */}
          <SortControl
            id="meetings-sort"
            options={SORT_PRESETS}
            value={sort}
            order={order}
            onChange={onSortChange}
          />
        </div>

        <div className={styles.cards}>
          {meetings.map((meeting, index) => (
            <MeetingCard
              key={meeting.id_meeting}
              meeting={meeting}
              index={index}
              onCancel={onCancel}
            />
          ))}
        </div>

        <Pagination
          page={payload.page}
          totalPages={payload.total_pages}
          total={payload.total}
          limit={payload.limit}
          onPageChange={onPageChange}
          onLimitChange={onLimitChange}
          limits={[10, 20, 50]}
          disabled={loading}
        />
      </div>

      <MeetingsAside
        rows={meetings}
        total={payload.total}
        user={user}
        role={role}
      />
    </div>
  );
}

/**
 * Listado de juntas de la comunidad (`/meetings`).
 *
 * @returns {JSX.Element} Sección del listado con un único `h1`.
 */
export default function MeetingsView() {
  useDocumentTitle("Juntas");
  const membership = useCommunityStore(selectMembership);
  const communityId = membership?.id_community ?? null;
  // Acceso por rol y datos de cuenta: el enlace de convocatoria solo se pinta para presidentes (render condicional, nunca ocultamiento por CSS) y la tarjeta de cuenta usa el usuario de la sesión.
  const { user, role } = useAuth();
  const canCreate = role === ROLES.PRESIDENT;
  // Anular junta (solo presidencia): diálogo de confirmación y recarga de la lista tras el cambio de estado.
  const showToast = useUiStore((s) => s.showToast);
  const [cancelTarget, setCancelTarget] = useState(null);
  const [cancelling, setCancelling] = useState(false);

  const [searchParams, setSearchParams] = useSearchParams();
  const page = Math.max(1, Number(searchParams.get("page")) || 1);
  const limit = Math.max(1, Number(searchParams.get("limit")) || DEFAULT_LIMIT);
  // Lista blanca: un valor manipulado en la URL se ignora (sin petición inválida) y la pestaña activa sigue siendo la primera.
  const rawStatus = searchParams.get("status") ?? "";
  const status = MEETING_STATES.includes(rawStatus) ? rawStatus : "";
  // Orden (lista blanca en la URL): criterio + dirección.
  const rawSort = searchParams.get("sort") ?? "";
  const sortValue = SORT_VALUES.includes(rawSort)
    ? rawSort
    : SORT_PRESETS[0].value;
  const preset =
    SORT_PRESETS.find((item) => item.value === sortValue) ?? SORT_PRESETS[0];
  const rawOrder = searchParams.get("order") ?? "";
  const effectiveOrder =
    rawOrder === "asc" || rawOrder === "desc" ? rawOrder : preset.defaultOrder;

  const fetchMeetings = useCallback(
    (
      options,
      requestedPage,
      requestedLimit,
      requestedState,
      requestedSort,
      requestedOrder,
    ) =>
      getMeetings(
        communityId,
        {
          page: requestedPage,
          limit: requestedLimit,
          ...(requestedState ? { state: requestedState } : {}),
          ...(requestedSort ? { sort: requestedSort } : {}),
          ...(requestedOrder ? { order: requestedOrder } : {}),
        },
        options,
      ),
    [communityId],
  );
  const { data, loading, error, execute } = useApi(fetchMeetings, {
    immediate: false,
  });

  // La URL manda: cada cambio de página/límite/filtro/orden reconsulta con cancelación de la petición anterior (useApi).
  useEffect(() => {
    if (!communityId) return;
    execute(page, limit, status, preset.sort, effectiveOrder);
  }, [
    communityId,
    page,
    limit,
    status,
    preset.sort,
    effectiveOrder,
    execute,
  ]);

  /** Escribe en la URL conservando el resto de parámetros. */
  const updateParams = (patch) => {
    const next = new URLSearchParams(searchParams);
    Object.entries(patch).forEach(([key, value]) => {
      if (value === null || value === undefined || value === "") {
        next.delete(key);
      } else {
        next.set(key, String(value));
      }
    });
    setSearchParams(next);
  };

  const retry = () => execute(page, limit, status, preset.sort, effectiveOrder);
  /** Anula la junta confirmada y recarga la lista. */
  const handleCancelConfirm = useCallback(async () => {
    if (!cancelTarget) return;
    setCancelling(true);
    try {
      await changeMeetingStatus(cancelTarget.id_meeting, "CANCELLED");
      showToast({ message: "Junta anulada correctamente.", type: "success" });
      setCancelTarget(null);
      await execute(page, limit, status, preset.sort, effectiveOrder);
    } catch (err) {
      showToast({
        message: err?.message || "No se pudo anular la junta.",
        type: "error",
      });
    } finally {
      setCancelling(false);
    }
  }, [cancelTarget, execute, page, limit, status, preset.sort, effectiveOrder, showToast]);
  const goToPage = (nextPage) => updateParams({ page: nextPage });
  const changeLimit = (nextLimit) =>
    updateParams({ limit: nextLimit, page: 1 });

  // Píldoras de la cabecera ("Convocatoria en curso" con punto pulsante + píldora de identidad): se derivan de las juntas ya cargadas y de la membresía, nunca de datos inventados; sin datos, el header no las pinta. Las fechas llegan en UTC (la API trabaja en UTC): se convierten
  // a hora local para ver la hora realmente convocada.
  const meetings = (data?.meetings ?? []).map(toLocalSchedule);
  const hasInProgress = meetings.some((m) => m.state === "IN_PROGRESS");
  const hasScheduled = meetings.some((m) => m.state === "SCHEDULED");

  // Hero "próxima convocatoria" (SECTION 1): la junta en curso o la programada más próxima de la página cargada.
  const upcoming =
    (hasInProgress
      ? meetings.find((m) => m.state === "IN_PROGRESS")
      : meetings
          .filter((m) => m.state === "SCHEDULED")
          .sort((a, b) => String(a.date).localeCompare(String(b.date)))[0]) ??
    null;

  const header = (
    <MeetingsHeader
      communityId={communityId}
      hasInProgress={hasInProgress}
      hasScheduled={hasScheduled}
      housing={membership?.housing ?? null}
      canCreate={canCreate}
    />
  );

  if (!communityId) {
    return (
      <section className={styles.view} aria-labelledby="meetings-title">
        {header}
        <EmptyState title="Sin comunidad asignada">
          Tu cuenta no tiene una comunidad activa. Pide una invitación al
          presidente para ver las juntas.
        </EmptyState>
      </section>
    );
  }

  return (
    <section className={styles.view} aria-labelledby="meetings-title">
      {header}

      <MeetingsTabs
        status={status}
        tabs={STATE_TABS}
        onSelect={(value) => updateParams({ status: value, page: 1 })}
      />

      <AsyncState
        loading={loading}
        error={error}
        data={data}
        onRetry={retry}
        isEmpty={(payload) => !payload?.meetings?.length}
        empty={
          <EmptyState title="Sin juntas">
            {status
              ? "No hay juntas con este estado."
              : "Cuando el presidente convocue una junta, aparecerá aquí."}
          </EmptyState>
        }
      >
        {(payload) => (
          <MeetingsList
            payload={payload}
            loading={loading}
            upcoming={upcoming}
            user={user}
            role={role}
            onCancel={canCreate ? setCancelTarget : null}
            onPageChange={goToPage}
            onLimitChange={changeLimit}
            sort={sortValue}
            order={effectiveOrder}
            onSortChange={(nextSort, nextOrder) =>
              updateParams({ sort: nextSort, order: nextOrder, page: 1 })
            }
          />
        )}
      </AsyncState>
      <ConfirmDialog
        open={cancelTarget !== null}
        onClose={() => setCancelTarget(null)}
        onConfirm={handleCancelConfirm}
        title="Anular junta"
        message={`Se anulará la junta «${cancelTarget?.title ?? ""}». Esta acción no se puede deshacer.`}
        confirmLabel="Anular junta"
        loading={cancelling}
      />
    </section>
  );
}
