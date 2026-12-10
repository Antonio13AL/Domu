import { Link } from "react-router-dom";
import AsyncState from "../../../components/states/AsyncState.jsx";
import Badge from "../../../components/ui/Badge.jsx";
import Button from "../../../components/ui/Button.jsx";
import DataTable from "../../../components/ui/DataTable.jsx";
import EmptyState from "../../../components/ui/EmptyState.jsx";
import Input from "../../../components/ui/Input.jsx";
import Pagination from "../../../components/ui/Pagination.jsx";
import Select from "../../../components/ui/Select.jsx";
import { useDocumentTitle } from "../../../hooks/useDocumentTitle.jsx";
import {
  formatDate,
  getIssueCategoryLabel,
  getIssueStatusLabel,
  getPriorityLabel,
} from "../../../utils/formatters.js";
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
  {
    key: "actions",
    header: "Acciones",
    align: "end",
    actions: true,
    render: (row) => (
      <Link className={styles.detailLink} to={`/issues/${row.id_issue}`}>
        Ver detalle
      </Link>
    ),
  },
];
/** Valores de los enums del backend para los tres selectores. */
const STATUS_VALUES = ["PENDING", "IN_PROGRESS", "RESOLVED", "REJECTED"];
const PRIORITY_VALUES = ["LOW", "MEDIUM", "HIGH", "URGENT"];
const CATEGORY_VALUES = [
  "PLUMBING",
  "ELECTRICAL",
  "ELEVATOR",
  "CLEANING",
  "SECURITY",
  "OTHER",
];
/**
 * Construye las opciones de un selector con «Todos» como primera.
 *
 * @param {string[]} values - Valores del enum.
 * @param {(value: string) => string} labelFor - Etiqueta en español.
 * @returns {{value: string, label: string}[]} Opciones del `Select`.
 */
function toOptions(values, labelFor) {
  return [
    { value: "", label: "Todos" },
    ...values.map((value) => ({ value, label: labelFor(value) })),
  ];
}
const STATUS_OPTIONS = toOptions(STATUS_VALUES, getIssueStatusLabel);
const PRIORITY_OPTIONS = toOptions(PRIORITY_VALUES, getPriorityLabel);
const CATEGORY_OPTIONS = toOptions(CATEGORY_VALUES, getIssueCategoryLabel);

/**
 * Listado de incidencias de la comunidad (`/issues`).
 *
 * Vista autocontenida: el estado en URL, el debounce y la consulta
 * de servidor viven en el hook `useIssuesQuery`; la barra de
 * búsqueda y filtros (antes un componente aparte) va inline porque
 * solo tiene sentido en esta vista. Aquí se componen filtros,
 * bloque de estados (`AsyncState`), tabla y paginación. Sin
 * comunidad activa no se pide nada al backend: estado vacío.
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
  const active = Boolean(search || status || priority || category);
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

      {/* Barra de búsqueda y filtros (grupo accesible). */}
      <div
        className={styles.filters}
        role="group"
        aria-label="Filtros de incidencias"
      >
        <label className={`${styles.field} ${styles["field--search"]}`}>
          <span className={styles["field-label"]}>Buscar</span>
          <Input
            type="search"
            value={search}
            placeholder="Título o descripción"
            onChange={(event) => onSearchChange(event.target.value)}
          />
        </label>
        <label className={styles.field}>
          <span className={styles["field-label"]}>Estado</span>
          <Select
            options={STATUS_OPTIONS}
            value={status}
            onChange={(event) => onFilterChange("status", event.target.value)}
          />
        </label>
        <label className={styles.field}>
          <span className={styles["field-label"]}>Prioridad</span>
          <Select
            options={PRIORITY_OPTIONS}
            value={priority}
            onChange={(event) => onFilterChange("priority", event.target.value)}
          />
        </label>
        <label className={styles.field}>
          <span className={styles["field-label"]}>Categoría</span>
          <Select
            options={CATEGORY_OPTIONS}
            value={category}
            onChange={(event) => onFilterChange("category", event.target.value)}
          />
        </label>
        {active ? (
          <div className={styles.clear}>
            <Button variant="ghost" onClick={clearFilters}>
              Limpiar filtros
            </Button>
          </div>
        ) : null}
      </div>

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
