import { useCallback, useEffect } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { getMeetings } from "../../../api/meetingsApi.js";
import AsyncState from "../../../components/states/AsyncState.jsx";
import Badge from "../../../components/ui/Badge.jsx";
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
 * La cabecera (antetítulo, `h1` y entradilla) sigue el mockup
 * `examples/juntas.html`. El detalle, la asistencia y las votaciones
 * llegan con los sub-bloques siguientes, por lo que
 * la tabla no tiene columna de acciones todavía.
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

  const header = (
    <header className={styles.header}>
      <div className={styles["header-text"]}>
        <p className={styles.eyebrow}>Gobernanza y participación</p>
        <h1 id="meetings-title" className={styles.title}>
          Juntas y votaciones
        </h1>
        <p className={styles.lead}>
          Convocatorias de juntas, asistencia y votaciones de tu comunidad.
        </p>
      </div>
      {canCreate ? (
        <Link className={styles.action} to="/meetings/new">
          Convocar junta
        </Link>
      ) : null}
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
        {(payload) => (
          <>
            <DataTable
              columns={COLUMNS}
              rows={payload.meetings}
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
          </>
        )}
      </AsyncState>
    </section>
  );
}
