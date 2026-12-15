import { useCallback, useEffect } from "react";
import { getAvailability } from "../../../api/bookingsApi.js";
import AsyncState from "../../../components/states/AsyncState.jsx";
import Skeleton from "../../../components/ui/Skeleton.jsx";
import { useApi } from "../../../hooks/useApi.jsx";
import { addDaysIso, todayIso } from "../../../utils/formatters.js";
import StepHead from "./StepHead.jsx";
import styles from "./SlotTable.module.css";

/**
 * Minutos desde medianoche de una cadena `HH:mm` o `HH:mm:ss`.
 *
 * @param {string} value - Hora del backend.
 * @returns {number} Minutos (0 si no es reconocible).
 */
function toMinutes(value) {
  const [hours, minutes] = String(value ?? "").split(":").map(Number);
  if (Number.isNaN(hours) || Number.isNaN(minutes)) return 0;
  return hours * 60 + minutes;
}

/**
 * Bloque 2 del editable: fecha y tabla de turnos del espacio.
 *
 * Réplica de la tabla estructurada de `examples/reservaeditar.html`
 * (Franja Horaria · Duración · Estado · Acción) sobre datos reales: los
 * turnos salen de `GET /bookings/availability` con
 * **`exclude_booking_id`**, de modo que la franja de la propia reserva no
 * aparece como ocupada y puede seguir seleccionada («Turno actual»).
 *
 * Estados de fila: `Ocupado` (deshabilitado y tachado), `Turno actual`
 * (la franja guardada, en azul) y `Disponible`. La fila seleccionada se
 * resalta y su botón pasa a «Seleccionado» (`aria-pressed`).
 *
 * Espacio y fecha llegan **controlados** desde la vista; `refreshToken`
 * fuerza una nueva consulta (p. ej. tras un `409`).
 *
 * @param {Object} props
 * @param {number|string|null} props.communityId - Comunidad activa.
 * @param {string} props.space - Nombre del espacio seleccionado.
 * @param {string} props.date - Fecha `YYYY-MM-DD`.
 * @param {(iso: string) => void} props.onDateChange - Cambio de fecha.
 * @param {number|string} props.excludeBookingId - Reserva que se edita (se excluye de las ocupadas).
 * @param {{start_time: string, end_time: string}|null} props.currentSlot - Franja guardada (null si fecha/espacio ya no coinciden con la reserva).
 * @param {{start_time: string, end_time: string}|null} props.selected - Franja elegida.
 * @param {(slot: {start_time: string, end_time: string}) => void} props.onSelect - Selección de turno.
 * @param {number} [props.refreshToken] - Contador que fuerza una nueva consulta.
 * @param {string|null} [props.dateError] - Error de validación de la fecha.
 * @param {boolean} [props.disabled=false] - Bloquea la interacción (reserva no editable).
 * @returns {JSX.Element} Sección «Selección de Nuevo Turno».
 */
export default function SlotTable({
  communityId,
  space,
  date,
  onDateChange,
  excludeBookingId,
  currentSlot,
  selected,
  onSelect,
  refreshToken = 0,
  dateError = null,
  disabled = false,
}) {
  const fetchAvailability = useCallback(
    (options) =>
      getAvailability(
        communityId,
        {
          space_name: space,
          booking_date: date,
          exclude_booking_id: excludeBookingId,
        },
        options
      ),
    [communityId, space, date, excludeBookingId]
  );
  const { data, loading, error, execute } = useApi(fetchAvailability, {
    immediate: false,
  });

  // La consulta sigue al espacio, a la fecha y a `refreshToken` (la
  // identidad de `execute` es estable). Sin espacio o sin fecha no se
  // pide nada.
  useEffect(() => {
    if (!communityId || !space || !date) return;
    execute();
  }, [communityId, space, date, refreshToken, execute]);

  const slotMinutes = data?.availability?.slot_minutes;

  return (
    <section className={styles.block} aria-labelledby="edit-slot">
      <StepHead
        step={2}
        id="edit-slot"
        title="Selección de Nuevo Turno"
        subtitle="Elige una nueva fecha o franja horaria disponible"
        meta={slotMinutes ? `Turnos de ${slotMinutes} min` : "Turnos del día"}
      />
      <div className={styles.dateRow}>
        <label className={styles.dateLabel} htmlFor="edit-booking-date">
          Fecha de la reserva
        </label>
        <div className={styles.dateControls}>
          <input
            id="edit-booking-date"
            className={styles.dateInput}
            type="date"
            value={date}
            min={todayIso()}
            max={addDaysIso(todayIso(), 30)}
            disabled={disabled}
            aria-invalid={dateError ? "true" : undefined}
            aria-describedby={dateError ? "edit-date-error" : "edit-date-hint"}
            onChange={(event) => onDateChange(event.target.value)}
          />
          <span id="edit-date-hint" className={styles.dateHint}>
            Puedes modificar la fecha hasta con 30 días de antelación.
          </span>
        </div>
        {dateError ? (
          <p id="edit-date-error" className={styles.error} role="alert">
            {dateError}
          </p>
        ) : null}
      </div>

      <AsyncState
        loading={loading}
        error={error}
        data={data}
        onRetry={execute}
        isEmpty={() => false}
        skeleton={<Skeleton variant="rect" height="12rem" />}
      >
        {(payload) => {
          const slots = payload.availability?.slots ?? [];
          if (slots.length === 0) {
            return (
              <p className={styles.empty}>
                Sin turnos disponibles para este día.
              </p>
            );
          }
          return (
            <div className={styles.tableWrap}>
              <table className={styles.table}>
                <caption className="sr-only">
                  Turnos del espacio {space} el {date}
                </caption>
                <thead>
                  <tr>
                    <th scope="col">Franja Horaria</th>
                    <th scope="col">Duración</th>
                    <th scope="col">Estado</th>
                    <th scope="col" className={styles.right}>
                      Acción
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {slots.map((slot, index) => {
                    // Normaliza a HH:mm: los turnos llegan en HH:mm:ss.
                    const start = String(slot.start_time).slice(0, 5);
                    const end = String(slot.end_time).slice(0, 5);
                    const busy = slot.status !== "FREE";
                    const isCurrent = Boolean(
                      currentSlot &&
                        currentSlot.start_time === start &&
                        currentSlot.end_time === end
                    );
                    const isSelected =
                      !busy &&
                      Boolean(
                        selected &&
                          selected.start_time === start &&
                          selected.end_time === end
                      );
                    const duration = toMinutes(end) - toMinutes(start);
                    const badge = busy
                      ? { label: "Ocupado", className: styles["badge--busy"] }
                      : isCurrent
                        ? {
                            label: "Turno actual",
                            className: styles["badge--current"],
                          }
                        : {
                            label: "Disponible",
                            className: styles["badge--free"],
                          };
                    const rowClasses = [
                      styles.row,
                      busy ? styles["row--busy"] : null,
                      isSelected ? styles["row--selected"] : null,
                    ]
                      .filter(Boolean)
                      .join(" ");
                    const timeClasses = [
                      styles.time,
                      busy ? styles["time--busy"] : null,
                      isSelected ? styles["time--selected"] : null,
                    ]
                      .filter(Boolean)
                      .join(" ");

                    return (
                      <tr
                        key={slot.slot ?? `${slot.start_time}-${index}`}
                        className={rowClasses}
                      >
                        <td className={timeClasses}>
                          {start} - {end}
                        </td>
                        <td className={styles.duration}>{duration} min</td>
                        <td>
                          <span
                            className={`${styles.badge} ${badge.className}`}
                          >
                            {badge.label}
                          </span>
                        </td>
                        <td className={styles.right}>
                          {busy ? (
                            <button
                              type="button"
                              className={styles.actionDisabled}
                              disabled
                            >
                              No disponible
                            </button>
                          ) : (
                            <button
                              type="button"
                              className={
                                isSelected
                                  ? styles.actionSelected
                                  : styles.action
                              }
                              aria-pressed={isSelected}
                              aria-label={`${isSelected ? "Turno seleccionado" : "Seleccionar turno"} ${start} - ${end}`}
                              disabled={disabled}
                              onClick={() =>
                                onSelect?.({ start_time: start, end_time: end })
                              }
                            >
                              {isSelected ? "Seleccionado" : "Seleccionar"}
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          );
        }}
      </AsyncState>
    </section>
  );
}
