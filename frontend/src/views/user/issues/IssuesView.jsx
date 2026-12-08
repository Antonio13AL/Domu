import AsyncState from "../../../components/states/AsyncState.jsx";
import Badge from "../../../components/ui/Badge.jsx";
import DataTable from "../../../components/ui/DataTable.jsx";
import EmptyState from "../../../components/ui/EmptyState.jsx";
import Pagination from "../../../components/ui/Pagination.jsx";
import { useDocumentTitle } from "../../../hooks/useDocumentTitle.jsx";
import {
  formatDate,
  getIssueStatusLabel,
  getPriorityLabel,
} from "../../../utils/formatters.js";
import IssuesFilters from "./IssuesFilters.jsx";
import styles from "./IssuesView.module.css";
import useIssuesQuery from "./useIssuesQuery.js";

/** Variante semántica del `Badge` por estado de incidencia. */
const STATUS_VARIANTS = Object.freeze({
  PENDING: "warning",
  IN_PROGRESS: "info",
  RESOLVED: "success",
  REJECTED: "danger",
});

/** Definición de columnas del listado (compartida por tabla y tarjetas). */
const COLUMNS = [
  { key: "title", header: "Título" },
  {
    key: "status",
    header: "Estado",
    render: (row) => (
      <Badge variant={STATUS_VARIANTS[row.status] ?? "neutral"}>
        {getIssueStatusLabel(row.status)}
      </Badge>
    ),
  },
  {
    key: "priority",
    header: "Prioridad",
    render: (row) => getPriorityLabel(row.priority),
  },
  {
    key: "created_at",
    header: "Creada",
    render: (row) => formatDate(row.created_at),
  },
];

/**
 * Listado de incidencias de la comunidad (`/issues`).
 *
 * Vista presentacional: el estado en URL, el debounce y la consulta
 * de servidor viven en el hook `useIssuesQuery`; aquí solo se
 * componen la barra de filtros, el bloque de estados
 * (`AsyncState`), la tabla y la paginación. Sin comunidad activa no
 * se pide nada al backend: se muestra un estado vacío explicativo.
 *
 * @returns {JSX.Element} Sección del listado con un único `h1`.
 */
export default function IssuesView() {
  useDocumentTitle("Incidencias");

  const {
    communityId,
    search,
    status,
    priority,
    category,
    data,
    loading,
    error,
    retry,
    goToPage,
    changeLimit,
    onSearchChange,
    onFilterChange,
    clearFilters,
  } = useIssuesQuery();

  if (!communityId) {
    return (
      <section className={styles.view}>
        <h1 className={styles.title}>Incidencias</h1>
        <EmptyState title="Sin comunidad asignada">
          Tu cuenta no tiene una comunidad activa. Pide una invitación al
          presidente para ver las incidencias.
        </EmptyState>
      </section>
    );
  }

  return (
    <section className={styles.view} aria-labelledby="issues-title">
      <h1 id="issues-title" className={styles.title}>
        Incidencias
      </h1>

      <IssuesFilters
        search={search}
        status={status}
        priority={priority}
        category={category}
        onSearchChange={onSearchChange}
        onFilterChange={onFilterChange}
        onClear={clearFilters}
      />

      <AsyncState
        loading={loading}
        error={error}
        data={data}
        onRetry={retry}
        isEmpty={(payload) => !payload?.issues?.length}
        empty={
          <EmptyState title="Sin incidencias">
            Cuando tu comunidad abra incidencias, aparecerán aquí.
          </EmptyState>
        }
      >
        {(payload) => (
          <>
            <DataTable
              columns={COLUMNS}
              rows={payload.issues}
              rowKey="id_issue"
              caption="Incidencias de la comunidad"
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
