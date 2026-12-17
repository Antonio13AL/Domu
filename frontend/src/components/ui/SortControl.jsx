import Select from "./Select.jsx";
import styles from "./SortControl.module.css";

/**
 * Control de ordenación: selector de criterio + botón de inversión.
 *
 * @param {Object} props
 * @param {string} props.id - Identificador del `<select>` (lo asocia el `<label>`).
 * @param {{value: string, label: string, defaultOrder?: "asc"|"desc"}[]} props.options Criterios disponibles. `defaultOrder` (por defecto `asc`) es la dirección que adopta el criterio al elegirlo.
 * @param {string} props.value - Criterio activo.
 * @param {"asc"|"desc"} props.order - Dirección activa.
 * @param {(value: string, order: "asc"|"desc") => void} props.onChange - Cambio de criterio o de dirección.
 * @param {string} [props.label] - Etiqueta del selector (por defecto «Ordenar por»).
 * @param {string} [props.className] - Clase adicional para maquetar el conjunto.
 * @returns {JSX.Element} Selector con botón de inversión.
 */
export default function SortControl({
  id,
  options,
  value,
  order,
  onChange,
  label = "Ordenar por",
  className,
}) {
  const active = options.find((option) => option.value === value) ?? options[0];
  const selectOptions = options.map((option) => ({
    value: option.value,
    label: option.label,
  }));
  const ascending = order !== "desc";

  return (
    <div className={[styles.control, className].filter(Boolean).join(" ")}>
      <label className={styles.label} htmlFor={id}>
        {label}
      </label>
      <div className={styles.row}>
        <Select
          id={id}
          options={selectOptions}
          value={active.value}
          className={styles.select}
          onChange={(event) => {
            const next = options.find(
              (option) => option.value === event.target.value,
            );
            if (!next) return;
            onChange(next.value, next.defaultOrder === "desc" ? "desc" : "asc");
          }}
        />
        <button
          type="button"
          className={styles.dir}
          aria-label={`Invertir el orden (ahora ${ascending ? "ascendente" : "descendente"})`}
          title="Invertir el orden"
          onClick={() => onChange(active.value, ascending ? "desc" : "asc")}
        >
          <span aria-hidden="true">{ascending ? "↑" : "↓"}</span>
        </button>
      </div>
    </div>
  );
}
