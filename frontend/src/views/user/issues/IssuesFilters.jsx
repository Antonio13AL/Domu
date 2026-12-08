import Button from "../../../components/ui/Button.jsx";
import Input from "../../../components/ui/Input.jsx";
import Select from "../../../components/ui/Select.jsx";
import {
  getIssueCategoryLabel,
  getIssueStatusLabel,
  getPriorityLabel,
} from "../../../utils/formatters.js";
import styles from "./IssuesFilters.module.css";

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
 * Barra de búsqueda y filtros del listado de incidencias.
 *
 * Componente presentacional: los valores llegan desde la URL y las
 * mutaciones salen por callbacks (la vista decide cómo escribirlas).
 * El campo de búsqueda es un `input type="search"` controlado; la
 * consulta debounced vive en la vista. El botón de limpiar solo se
 * pinta cuando hay algún filtro activo.
 *
 * @param {Object} props
 * @param {string} props.search - Texto de búsqueda actual.
 * @param {string} props.status - Filtro de estado actual.
 * @param {string} props.priority - Filtro de prioridad actual.
 * @param {string} props.category - Filtro de categoría actual.
 * @param {(value: string) => void} props.onSearchChange - Nueva búsqueda.
 * @param {(key: string, value: string) => void} props.onFilterChange - Cambia un selector (`status`/`priority`/`category`).
 * @param {() => void} props.onClear - Elimina todos los filtros.
 * @returns {JSX.Element} Barra de filtros con grupo accesible.
 */
export default function IssuesFilters({
  search,
  status,
  priority,
  category,
  onSearchChange,
  onFilterChange,
  onClear,
}) {
  const active = Boolean(search || status || priority || category);

  return (
    <div className={styles.filters} role="group" aria-label="Filtros de incidencias">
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
          <Button variant="ghost" onClick={onClear}>
            Limpiar filtros
          </Button>
        </div>
      ) : null}
    </div>
  );
}
