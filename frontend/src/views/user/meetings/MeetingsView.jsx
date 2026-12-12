import { useCallback, useEffect } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { getMeetings } from "../../../api/meetingsApi.js";
import CalendarIcon from "../../../assets/calendar.svg?react";
import HomeIcon from "../../../assets/home.svg?react";
import PlusIcon from "../../../assets/plus.svg?react";
import AsyncState from "../../../components/states/AsyncState.jsx";
import Badge from "../../../components/ui/Badge.jsx";
import Card from "../../../components/ui/Card.jsx";
import DataTable from "../../../components/ui/DataTable.jsx";
import EmptyState from "../../../components/ui/EmptyState.jsx";
import Pagination from "../../../components/ui/Pagination.jsx";
import { useApi } from "../../../hooks/useApi.jsx";
import { useAuth } from "../../../hooks/useAuth.jsx";
import { useDocumentTitle } from "../../../hooks/useDocumentTitle.jsx";
import {
  selectMembership,
  useCommunityStore,
} from "../../../stores/communityStore.js";
import {
  formatDate,
  formatTime,
  getMeetingStateLabel,
} from "../../../utils/formatters.js";
import { ROLES } from "../../../utils/permissions.js";
import styles from "./MeetingsView.module.css";

/** Tamaño de página por defecto mientras la URL no lo indique. */
const DEFAULT_LIMIT = 20;

/**
 * Variante semántica del `Badge` por estado de junta, según la
 * tabla de `frontend-rules.md`: ámbar = pendiente (programada),
 * azul = en curso, verde = cerrada (celebrada), rojo = cancelada.
 */
const STATE_VARIANTS = Object.freeze({
  SCHEDULED: "warning",
  IN_PROGRESS: "info",
  CLOSED: "success",
  CANCELLED: "danger",
});

/** Definición de columnas del listado (compartida por tabla y tarjetas). */
const COLUMNS = [
  {
    key: "title",
    header: "Título",
    // El título es el enlace al detalle (nombre de enlace descriptivo,
    // sin columna de acciones extra).
    render: (row) => (
      <Link className={styles.link} to={`/meetings/${row.id_meeting}`}>
        {row.title}
      </Link>
    ),
  },
  {
    key: "date",
    header: "Fecha",
    render: (row) => formatDate(row.date),
  },
  {
    key: "time",
    header: "Horario",
    render: (row) =>
      row.end_time
        ? `${formatTime(row.start_time)} – ${formatTime(row.end_time)}`
        : formatTime(row.start_time),
  },
  {
    key: "state",
    header: "Estado",
    render: (row) => (
      <Badge variant={STATE_VARIANTS[row.state] ?? "neutral"}>
        {getMeetingStateLabel(row.state)}
      </Badge>
    ),
  },
];

/**
 * Listado de juntas de la comunidad (`/meetings`).
 *
 * Vista autocontenida siguiendo el patrón de `IssuesView`: el estado
 * de paginación vive en la URL (compartible y navegable con «atrás»),
 * la consulta se deriva con `useApi` + cancelación, y los estados de
 * carga/vacío/error los aporta `AsyncState`. Sin comunidad activa no
 * se pide nada al backend: estado vacío con el `h1` intacto.
 *
 * La estructura replica el mockup `examples/juntas.html`: cabecera
 * con antetítulo (etiqueta esmeralda + código de comunidad), `h1`,
 * entradilla y píldora de identidad junto a la de estado; rejilla
 * de 12 columnas con hero de la próxima convocatoria (solo cuando
 * hay junta programada o en curso en los datos cargados) y panel
 * lateral con resumen por estado y actas publicadas de la página;
 * la cabecera de sección con recuento sobre la tabla. Todo el
 * contenido deriva del payload: no se inventan datos ni se hacen
 * fetch nuevos. El detalle, la asistencia y las votaciones llegan
 * con los sub-bloques anteriores.
 *
 * @returns {JSX.Element} Sección del listado con un único `h1`.
 */
export default function MeetingsView() {
  useDocumentTitle("Juntas y votaciones");
  const membership = useCommunityStore(selectMembership);
  const communityId = membership?.id_community ?? null;
  // Acceso por rol: el enlace de convocatoria solo se pinta para
  // presidentes (render condicional, nunca ocultamiento por CSS).
  const { role } = useAuth();
  const canCreate = role === ROLES.PRESIDENT;

  const [searchParams, setSearchParams] = useSearchParams();
  const page = Math.max(1, Number(searchParams.get("page")) || 1);
  const limit = Math.max(1, Number(searchParams.get("limit")) || DEFAULT_LIMIT);

  const fetchMeetings = useCallback(
    (options, requestedPage, requestedLimit) =>
      getMeetings(
        communityId,
        { page: requestedPage, limit: requestedLimit },
        options,
      ),
    [communityId],
  );
  const { data, loading, error, execute } = useApi(fetchMeetings, {
    immediate: false,
  });

  // La URL manda: cada cambio de página/límite reconsulta con
  // cancelación de la petición anterior (useApi).
  useEffect(() => {
    if (!communityId) return;
    execute(page, limit);
  }, [communityId, page, limit, execute]);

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

  const retry = () => execute(page, limit);
  const goToPage = (nextPage) => updateParams({ page: nextPage });
  const changeLimit = (nextLimit) =>
    updateParams({ limit: nextLimit, page: 1 });

  // Píldora de estado de la cabecera (mockup: «Convocatoria en
  // curso» con punto): se deriva de las juntas ya cargadas, nunca
  // de datos inventados; sin datos, no se pinta.
  const meetings = data?.meetings ?? [];
  const hasInProgress = meetings.some((m) => m.state === "IN_PROGRESS");
  const hasScheduled = meetings.some((m) => m.state === "SCHEDULED");
  const statusPill = hasInProgress ? (
    <Badge variant="success" dot className={styles["status-pill"]}>
      Junta en curso
    </Badge>
  ) : hasScheduled ? (
    <Badge variant="success" dot className={styles["status-pill"]}>
      Convocatoria en curso
    </Badge>
  ) : null;

  // Píldora de identidad (mockup: píldora blanca con icono): usa la
  // vivienda real de la membresía; sin vivienda, no se pinta.
  const housingPill = membership?.housing ? (
    <span className={styles["id-pill"]}>
      <HomeIcon aria-hidden="true" />
      {`Vivienda: ${membership.housing}`}
    </span>
  ) : null;

  // Hero «próxima convocatoria» (mockup: SECTION 1): la junta en
  // curso o la programada más próxima de la página cargada.
  const upcoming =
    (hasInProgress
      ? meetings.find((m) => m.state === "IN_PROGRESS")
      : meetings
          .filter((m) => m.state === "SCHEDULED")
          .sort((a, b) => String(a.date).localeCompare(String(b.date)))[0]) ??
    null;

  const hero = upcoming ? (
    <article className={styles.hero}>
      <div className={styles["hero-tags"]}>
        <div className={styles["hero-tag-group"]}>
          <span className={styles["hero-tag"]}>
            {`Convocatoria Nº ${upcoming.id_meeting}`}
          </span>
          <Badge variant={STATE_VARIANTS[upcoming.state] ?? "neutral"}>
            {getMeetingStateLabel(upcoming.state)}
          </Badge>
        </div>
        <span className={styles["hero-code"]}>
          {`Emitida ${formatDate(upcoming.created_at)}`}
        </span>
      </div>
      <div className={styles["hero-body"]}>
        <h2 className={styles["hero-title"]}>{upcoming.title}</h2>
        <p className={styles["hero-date"]}>
          <CalendarIcon aria-hidden="true" />
          <span>
            <strong>{formatDate(upcoming.date)}</strong>
            {upcoming.end_time
              ? ` · ${formatTime(upcoming.start_time)} – ${formatTime(upcoming.end_time)}`
              : ` · ${formatTime(upcoming.start_time)}`}
          </span>
        </p>
        {upcoming.agenda ? (
          <p className={styles["hero-agenda"]}>{upcoming.agenda}</p>
        ) : null}
      </div>
      <div className={styles["hero-footer"]}>
        <Link
          className={styles.action}
          to={`/meetings/${upcoming.id_meeting}`}
        >
          Ver detalle
        </Link>
      </div>
    </article>
  ) : null;

  const header = (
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
          Juntas y votaciones
        </h1>
        <p className={styles.lead}>
          Convocatorias de juntas, asistencia y votaciones de tu comunidad.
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

      <AsyncState
        loading={loading}
        error={error}
        data={data}
        onRetry={retry}
        isEmpty={(payload) => !payload?.meetings?.length}
        empty={
          <EmptyState title="Sin juntas">
            Cuando el presidente convocue una junta, aparecerá aquí.
          </EmptyState>
        }
      >
        {(payload) => {
          const rows = payload.meetings;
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
            {
              label: "Celebradas",
              value: rows.filter((m) => m.state === "CLOSED").length,
            },
            {
              label: "Canceladas",
              value: rows.filter((m) => m.state === "CANCELLED").length,
            },
          ];
          return (
            // Rejilla del mockup (xl: 8 + 4): contenido principal y
            // panel lateral; en móvil se apila en una sola columna.
            <div className={styles.grid}>
              <div className={styles["main-col"]}>
                {hero}
                {/* Cabecera de sección con recuento (mockup: título +
                    píldora «N Acuerdos» + matiz a la derecha). */}
                <div className={styles["list-header"]}>
                  <div className={styles["list-heading"]}>
                    <h2 className={styles["list-title"]}>
                      Convocatorias de la comunidad
                    </h2>
                    <Badge variant="neutral">
                      {`${payload.total} ${
                        payload.total === 1 ? "convocatoria" : "convocatorias"
                      }`}
                    </Badge>
                  </div>
                  <span className={styles["list-hint"]}>
                    Ordenadas por fecha
                  </span>
                </div>
                <DataTable
                  columns={COLUMNS}
                  rows={rows}
                  rowKey="id_meeting"
                  caption="Juntas de la comunidad"
                />
                <Pagination
                  page={payload.page}
                  totalPages={payload.total_pages}
                  total={payload.total}
                  limit={payload.limit}
                  onPageChange={goToPage}
                  onLimitChange={changeLimit}
                  limits={[10, 20, 50]}
                  disabled={loading}
                />
              </div>

              {/* Panel lateral (mockup: columna de tarjetas): datos
                  reales de la página cargada, sin fetch nuevos. */}
              <div className={styles.aside}>
                <Card
                  title="Resumen"
                  titleAs="h2"
                  meta={`${rows.length} ${rows.length === 1 ? "junta" : "juntas"}`}
                >
                  <dl className={styles.stats}>
                    {stats.map((stat) => (
                      <div key={stat.label} className={styles["stat-row"]}>
                        <dt>{stat.label}</dt>
                        <dd>{stat.value}</dd>
                      </div>
                    ))}
                  </dl>
                </Card>
                <Card
                  title="Actas publicadas"
                  titleAs="h2"
                  meta={`${actas.length} en esta página`}
                >
                  {actas.length ? (
                    <ul className={styles["actas-list"]}>
                      {actas.map((m) => (
                        <li key={m.id_meeting}>
                          <Link
                            className={styles["acta-link"]}
                            to={`/meetings/${m.id_meeting}`}
                          >
                            <span className={styles["acta-title"]}>
                              {m.title}
                            </span>
                            <span className={styles["acta-date"]}>
                              {formatDate(m.date)}
                            </span>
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
              </div>
            </div>
          );
        }}
      </AsyncState>
    </section>
  );
}
