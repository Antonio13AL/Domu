import { useCallback, useEffect } from "react";
import { getAvailability } from "../../../api/bookingsApi.js";
import AsyncState from "../../../components/states/AsyncState.jsx";
import { useApi } from "../../../hooks/useApi.jsx";
import styles from "./AvailabilityGrid.module.css";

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
 * Estado de un turno devuelto por el backend (`status` del catálogo).
 *
 * El servidor devuelve `slots` en `HH:mm:ss` y las ocupadas en `HH:mm`,
 * así que la coincidencia con las reservas propias se calcula por
 * solape de intervalos en minutos (no por igualdad de cadenas).
 *
 * @param {{start_time: string, end_time: string, status: string}} slot - Turno de `availability.slots`.
 * @param {{id_booking: number, start_time: string, end_time: string}[]} [occupied] - Franjas ocupadas.
 * @param {number[]} [ownBookingIds] - Identificadores de las reservas propias.
 * @returns {"free"|"mine"|"busy"} Estado del turno.
 */
function resolveSlot(slot, occupied = [], ownBookingIds = []) {
  if (slot.status === "FREE") return "free";

  const from = toMinutes(slot.start_time);
  const to = toMinutes(slot.end_time);
  const clash = occupied.find(
    (item) => from < toMinutes(item.end_time) && toMinutes(item.start_time) < to,
  );
  return clash && ownBookingIds.includes(clash.id_booking) ? "mine" : "busy";
}

/** Etiqueta visible de cada turno (la del prototipo). */
const STATE_LABELS = Object.freeze({
  free: "Disponible",
  mine: "Tu reserva",
  busy: "Ocupado",
});

/**
 * Rejilla de turnos del paso «Fecha y Franja Horaria» del alta de reserva.
 *
 * Réplica de la rejilla de `examples/reservanueva.html`: chips en 2–3
 * columnas con el rango en mono y su estado —`Disponible`, `Seleccionado`,
 * `Ocupado` (deshabilitado) o `Tu reserva`—. Los turnos los calcula el
 * backend (`availability.slots[]`) según el horario del espacio, así que
 * el cliente solo pinta y selecciona.
 *
 * Espacio y fecha llegan **controlados** desde la vista; `refreshToken`
 * fuerza una nueva consulta (p. ej. tras un `409`) y `selected` resalta
 * el turno elegido.
 *
 * @param {Object} props
 * @param {number|string} props.communityId - Comunidad activa.
 * @param {string} props.space - Nombre del espacio seleccionado.
 * @param {string} props.date - Fecha `YYYY-MM-DD`.
 * @param {number} [props.refreshToken] - Contador que fuerza una nueva consulta.
 * @param {{space_name: string, booking_date: string, start_time: string, end_time: string}|null} [props.selected] - Turno elegido.
 * @param {(slot: {space_name: string, booking_date: string, start_time: string, end_time: string}) => void} [props.onSelect] - Selección de turno.
 * @param {number[]} [props.ownBookingIds] - Reservas propias (se muestran como «Tu reserva»).
 * @returns {JSX.Element} Bloque «Turnos disponibles».
 */
export default function AvailabilityGrid({
  communityId,
  space,
  date,
  refreshToken = 0,
  selected = null,
  onSelect,
  ownBookingIds = [],
}) {
  const fetchAvailability = useCallback(
    (options) =>
      getAvailability(
        communityId,
        { space_name: space, booking_date: date },
        options,
      ),
    [communityId, space, date],
  );
  const { data, loading, error, execute } = useApi(fetchAvailability, {
    immediate: false,
  });

  // La consulta sigue al espacio, a la fecha y a `refreshToken`: `execute`
  // tiene identidad estable, así que deben figurar en las dependencias
  // (useApi cancela la petición anterior). Sin espacio no se pide nada.
  useEffect(() => {
    if (!communityId || !space || !date) return;
    execute();
  }, [communityId, space, date, refreshToken, execute]);

  return (
    <div className={styles.block}>
      <div className={styles["block-head"]}>
        <span className={styles["block-label"]}>Turnos disponibles</span>
      </div>

      <AsyncState
        loading={loading}
        error={error}
        data={data}
        onRetry={execute}
        isEmpty={() => false}
      >
        {(payload) => {
          const slots = payload.availability?.slots ?? [];
          const occupied = payload.availability?.occupied ?? [];

          if (slots.length === 0) {
            return (
              <p className={styles.empty}>
                Sin turnos disponibles para este día.
              </p>
            );
          }

          return (
            <div
              className={styles.slots}
              role="group"
              aria-label="Turnos disponibles"
            >
              {slots.map((slot, index) => {
                const state = resolveSlot(slot, occupied, ownBookingIds);
                // Normaliza a HH:mm: los turnos llegan en HH:mm:ss.
                const start = String(slot.start_time).slice(0, 5);
                const end = String(slot.end_time).slice(0, 5);
                const isSelected =
                  state === "free" &&
                  selected?.space_name === space &&
                  selected?.booking_date === date &&
                  selected?.start_time === start &&
                  selected?.end_time === end;
                const label = isSelected ? "Seleccionado" : STATE_LABELS[state];

                return (
                  <button
                    key={slot.slot ?? `${slot.start_time}-${index}`}
                    type="button"
                    className={[
                      styles.slot,
                      styles[`slot--${state}`],
                      isSelected ? styles["slot--selected"] : null,
                    ]
                      .filter(Boolean)
                      .join(" ")}
                    disabled={state !== "free"}
                    aria-pressed={state === "free" ? isSelected : undefined}
                    aria-label={`${start} - ${end} ${label}`}
                    onClick={() =>
                      onSelect?.({
                        space_name: space,
                        booking_date: date,
                        start_time: start,
                        end_time: end,
                      })
                    }
                  >
                    <span className={styles["slot-time"]}>
                      {start} - {end}
                    </span>
                    <span className={styles["slot-state"]}>{label}</span>
                  </button>
                );
              })}
            </div>
          );
        }}
      </AsyncState>
    </div>
  );
}
