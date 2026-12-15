import ShieldIcon from "../../../assets/shield.svg?react";
import Button from "../../../components/ui/Button.jsx";
import { formatDate } from "../../../utils/formatters.js";
import styles from "./ChangeSummary.module.css";

/**
 * Columna derecha del editable: comparativa de cambios, acciones y
 * política de modificación.
 *
 * Réplica del bloque derecho de `examples/reservaeditar.html` con datos
 * reales: la comparativa refleja la instalación y la fecha efectivas, la
 * franja actual guardada y el nuevo horario solo cuando difiere (con
 * «Sin cambios en el turno horario» en caso contrario). Los botones se
 * habilitan solo con cambios pendientes, y la política resume las reglas
 * reales del backend (edición mientras `PENDING`, nueva franja
 * comprobada contra solapamientos).
 *
 * @param {Object} props
 * @param {string} props.space - Instalación efectiva de la reserva.
 * @param {string} props.date - Fecha efectiva `YYYY-MM-DD`.
 * @param {{start_time: string, end_time: string}|null} props.originalSlot - Franja guardada.
 * @param {{start_time: string, end_time: string}|null} props.newSlot - Nueva franja (null si no cambió).
 * @param {boolean} props.dirty - ¿Hay cambios pendientes de guardar?
 * @param {boolean} props.submitting - Envío en curso.
 * @param {() => void} props.onDiscard - Descarta los cambios.
 * @returns {JSX.Element} Columna de comparativa y política.
 */
export default function ChangeSummary({
  space,
  date,
  originalSlot,
  newSlot,
  dirty,
  submitting,
  onDiscard,
}) {
  return (
    <aside className={styles.aside}>
      <div className={styles.panel}>
        <h2 className={styles.panelTitle}>Comparativa de Cambios</h2>
        <div className={styles.group}>
          <dl className={styles.summary}>
            <div className={styles.row}>
              <dt>Instalación</dt>
              <dd className={styles.value}>{space || "—"}</dd>
            </div>
            <div className={styles.row}>
              <dt>Fecha</dt>
              <dd className={`${styles.value} ${styles.mono}`}>
                {formatDate(date) || "—"}
              </dd>
            </div>
            <div className={styles.row}>
              <dt>Horario</dt>
              <dd className={styles.slotBox}>
                <span className={styles.slotLine}>
                  <span className={styles.slotLabel}>Actual:</span>
                  <span className={styles.mono}>
                    {originalSlot
                      ? `${originalSlot.start_time} - ${originalSlot.end_time}`
                      : "—"}
                  </span>
                </span>
                {newSlot ? (
                  <span className={styles.slotNew}>
                    <span>Nuevo horario:</span>
                    <span className={styles.mono}>
                      {newSlot.start_time} - {newSlot.end_time}
                    </span>
                  </span>
                ) : (
                  <span className={styles.noChange}>
                    Sin cambios en el turno horario
                  </span>
                )}
              </dd>
            </div>
          </dl>
        </div>
        <div className={styles.actions}>
          <Button type="submit" fullWidth disabled={!dirty || submitting}>
            {submitting ? "Guardando…" : "Guardar Cambios"}
            <span aria-hidden="true"> ✓</span>
          </Button>
          <Button
            type="button"
            variant="secondary"
            fullWidth
            disabled={!dirty || submitting}
            onClick={onDiscard}
          >
            Descartar Cambios
          </Button>
        </div>
      </div>
      {/* Política real: espejo de lo que admite `PATCH /bookings/:id`. */}
      <div className={styles.panel}>
        <div className={styles.policyHead}>
          <ShieldIcon className={styles.policyIcon} aria-hidden="true" />
          <h3 className={styles.policyTitle}>Política de Modificación</h3>
        </div>
        <p className={styles.policyText}>
          Los cambios de horario o instalación se aplican mientras la
          reserva siga <strong>pendiente</strong>; la nueva franja se
          comprueba contra las reservas vigentes.
        </p>
      </div>
    </aside>
  );
}
