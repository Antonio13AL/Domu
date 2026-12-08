import {
  getBookingStatusLabel,
  getIssueStatusLabel,
  getRoleLabel,
} from "../../../utils/formatters.js";
import Card from "../../../components/ui/Card.jsx";
import styles from "./CommunityMetrics.module.css";

/**
 * Métricas de comunidad del panel para el rol `PRESIDENT`.
 *
 * Presenta el bloque de métricas que devuelve `dashboardApi.getSummary`
 * para presidentes: miembros activos (total y por rol), incidencias por
 * estado y reservas por estado. Los estados y roles se muestran con sus
 * etiquetas en español (`formatters.js`).
 *
 * El bloque completo. Sin métricas (vecino o sin datos) no se
 * renderiza nada.
 *
 * @param {Object} [props]
 * @param {{active_members?: {total: number, by_role: Record<string, number>},
 *   issues_by_status?: Record<string, number>,
 *   bookings_by_status?: Record<string, number>}} [props.metrics] -
 *   Bloque `kpis` del presidente; sin datos → `null`.
 * @returns {JSX.Element|null} Sección de métricas o `null`.
 */
export default function CommunityMetrics({ metrics = null }) {
  if (!metrics) return null;

  const members = metrics.active_members ?? null;
  const issues = metrics.issues_by_status ?? null;
  const bookings = metrics.bookings_by_status ?? null;
  if (!members && !issues && !bookings) return null;

  return (
    <section
      className={styles.section}
      aria-labelledby="community-metrics-title"
    >
      <h2 id="community-metrics-title">Comunidad</h2>
      <div className={styles.grid}>
        {members ? (
          <Card title="Miembros activos">
            <p className={styles.total}>{members.total}</p>
            <ul className={styles.list}>
              {Object.entries(members.by_role ?? {}).map(([role, count]) => (
                <li key={role}>
                  {getRoleLabel(role) ?? role}: {count}
                </li>
              ))}
            </ul>
          </Card>
        ) : null}
        {issues ? (
          <StatusList
            title="Incidencias por estado"
            counts={issues}
            labelFor={getIssueStatusLabel}
          />
        ) : null}
        {bookings ? (
          <StatusList
            title="Reservas por estado"
            counts={bookings}
            labelFor={getBookingStatusLabel}
          />
        ) : null}
      </div>
    </section>
  );
}

/**
 * Tarjeta con un desglose de conteos etiquetados.
 *
 * @param {Object} props
 * @param {string} props.title - Título de la tarjeta.
 * @param {Record<string, number>} props.counts - Conteos por clave.
 * @param {(key: string) => string} props.labelFor - Etiqueta en español
 *   de cada clave.
 * @returns {JSX.Element} Tarjeta con la lista de conteos.
 */
function StatusList({ title, counts, labelFor }) {
  return (
    <Card title={title}>
      <ul className={styles.list}>
        {Object.entries(counts).map(([status, count]) => (
          <li key={status}>
            {labelFor(status)}: {count}
          </li>
        ))}
      </ul>
    </Card>
  );
}
