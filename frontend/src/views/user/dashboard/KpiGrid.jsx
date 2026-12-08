import StatCard from "../../../components/ui/StatCard.jsx";
import styles from "./KpiGrid.module.css";

/**
 * Rejilla de indicadores del panel .
 *
 * Renderiza una `StatCard` por cada indicador recibido y no pinta nada
 * cuando la lista está vacía.
 *
 * Cada ítem ya llega en forma de presentación:
 *
 * @param {Object} [props]
 * @param {Array<{id: string|number, label: string, value: string|number,
 *   unit?: string, context?: string}>} [props.items] - Indicadores a
 *   mostrar; sin datos, `null` o vacío → la sección no se renderiza.
 * @returns {JSX.Element|null} Rejilla de indicadores o `null`.
 */
export default function KpiGrid({ items }) {
  if (!items || items.length === 0) return null;

  return (
    <section className={styles.section} aria-labelledby="kpi-grid-title">
      <h2 id="kpi-grid-title" className={styles.title}>
        Indicadores
      </h2>
      <div className={styles.grid}>
        {items.map((item) => (
          <StatCard
            key={item.id}
            label={item.label}
            value={item.value}
            unit={item.unit}
            context={item.context}
          />
        ))}
      </div>
    </section>
  );
}
