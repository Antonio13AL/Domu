import { useCallback, useEffect, useState } from "react";
import ChevronRightIcon from "../../../assets/chevron_right.svg?react";
import { getAvailability } from "../../../api/bookingsApi.js";
import AsyncState from "../../../components/states/AsyncState.jsx";
import { useApi } from "../../../hooks/useApi.jsx";
import { BOOKING_MAX_ADVANCE_DAYS } from "../../../utils/constants.js";
import { addDaysIso, todayIso } from "../../../utils/formatters.js";
import styles from "./AvailabilityGrid.module.css";

/**
 * Etiqueta larga en español ("martes, 14 de diciembre").
 *
 * @param {string} iso - Fecha `YYYY-MM-DD`.
 * @returns {string} Fecha formateada con `Intl`.
 */
function formatLongDate(iso) {
  // Fecha vacía o malformada (p. ej. campo borrado a mano): no se
  // formatea nada en lugar de lanzar `RangeError` y tumbar la vista.
  if (typeof iso !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return "";
  const [year, month, day] = iso.split("-").map(Number);
  const formatted = new Intl.DateTimeFormat("es-ES", {
    weekday: "long",
    day: "numeric",
    month: "long",
  }).format(new Date(year, month - 1, day));
  return Number.isNaN(new Date(year, month - 1, day).getTime()) ? "" : formatted;
}

/**
 * Estado de un turno devuelto por el backend (`status` del catálogo).
 *
 * @param {{start_time: string, end_time: string, status: string}} slot - Turno de `availability.slots`.
 * @param {{id_booking: number, start_time: string, end_time: string}[]} occupied - Franjas ocupadas.
 * @param {number[]} ownBookingIds - Identificadores de las reservas propias.
 * @returns {"free"|"mine"|"busy"} Estado del turno.
 */
function resolveSlot(slot, occupied, ownBookingIds) {
  if (slot.status === "FREE") return "free";
  const clash = (occupied ?? []).find(
    (item) =>
      item.start_time === slot.start_time_time && item.end_time === slot.end_time_time,
  );
  return ownBookingIds.includes(clash?.id_booking) ? "mine" : "busy";
}

/** Etiqueta visible de cada estado de turno. */
const STATE_LABELS = Object.freeze({
  free: "Libre",
  mine: "Tu reserva",
  busy: "No disponible",
});

/**
 * Rejilla de disponibilidad de un espacio concreto en una fecha.
 *
 * Elige espacio (catálogo real de la comunidad: prop `spaces`, cargada
 * por el contenedor desde `GET /spaces/:id`) y día (de hoy a 30 días
 * por delante), consulta `GET /bookings/availability` y pinta los
 * turnos que devuelve el backend (`availability.slots`, con
 * `slot_minutes` y horario reales del espacio) marcando cada uno como
 * libre, ocupado o como la reserva propia. Un turno libre se puede
 * elegir: la selección se comunica al contenedor mediante `onSelect`.
 *
 * Espacio y día pueden venir controlados desde el contenedor (el
 * formulario de reserva comparte el mismo estado); si no se pasan, la
 * rejilla gestiona los suyos.
 *
 * @param {Object} props
 * @param {number|string} props.communityId - Comunidad activa.
 * @param {{name: string, capacity?: number, equipment?: string|null}[]} [props.spaces]
 *   Catálogo real de espacios de la comunidad.
 * @param {string} [props.space] - Espacio controlado.
 * @param {string} [props.date] - Fecha controlada `YYYY-MM-DD`.
 * @param {(space: string) => void} [props.onSpaceChange] - Cambio de espacio.
 * @param {(date: string) => void} [props.onDateChange] - Cambio de fecha.
 * @param {number} [props.refreshToken] - Contador que fuerza una nueva
 *   consulta sin tocar espacio ni fecha (p. ej. tras un `409`): la rejilla
 *   se queda desactualizada si alguien reserva mientras se rellena el
 *   formulario.
 * @param {number[]} [props.ownBookingIds] - Reservas propias (para resaltarlas).
 * @param {{space_name: string, booking_date: string, start_time: string, end_time: string}|null} [props.selected] - Turno elegido.
 * @param {(slot: object) => void} [props.onSelect] - Callback de selección.
 * @returns {JSX.Element} Sección de disponibilidad con su `h2`.
 */
export default function AvailabilityGrid({
  communityId,
  spaces = [],
  space: controlledSpace,
  date: controlledDate,
  onSpaceChange,
  onDateChange,
  refreshToken = 0,
  ownBookingIds = [],
  selected = null,
  onSelect,
}) {
  const [internalSpace, setInternalSpace] = useState("");
  const [internalDate, setInternalDate] = useState(todayIso);

  // Sin control externo, el primer espacio del catálogo es el activo.
  // `spaces` puede ser `null` mientras carga: optional chaining.
  const space = controlledSpace ?? (internalSpace || spaces?.[0]?.name || "");
  const date = controlledDate ?? internalDate;

  /** Aplica un cambio de espacio (controlado o interno). */
  const changeSpace = (value) => {
    if (controlledSpace === undefined) setInternalSpace(value);
    onSpaceChange?.(value);
  };

  /** Aplica un cambio de fecha (controlado o interno). */
  const changeDate = (value) => {
    if (controlledDate === undefined) setInternalDate(value);
    onDateChange?.(value);
  };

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

  // La consulta sigue a la selección de espacio o de día: `execute` tiene
  // identidad estable, así que `space`, `date` y `refreshToken` deben
  // figurar en las dependencias (useApi cancela la petición anterior).
  // Sin espacio (catálogo aún vacío) o sin fecha (campo borrado a mano)
  // no se consulta: el backend respondería `400`.
  useEffect(() => {
    if (!communityId || !space || !date) return;
    execute();
  }, [communityId, space, date, refreshToken, execute]);

  const minDate = todayIso();
  const maxDate = addDaysIso(minDate, BOOKING_MAX_ADVANCE_DAYS);
  const canGoPrev = date > minDate;
  const canGoNext = date < maxDate;

  return (
    <section className={styles.section} aria-labelledby="availability-title">
      <header className={styles.header}>
        <div className={styles["header-text"]}>
          <p className={styles.eyebrow}>Espacios y turnos</p>
          <h2 id="availability-title" className={styles.title}>
            Comprobar disponibilidad
          </h2>
        </div>

        {/* Navegación de días: de hoy a hoy + 30 (límite del servidor). */}
        <div className={styles.stepper}>
          <button
            type="button"
            className={styles["step-button"]}
            aria-label="Día anterior"
            disabled={!canGoPrev}
            onClick={() => changeDate(addDaysIso(date, -1))}
          >
            <ChevronRightIcon className={styles["step-icon--prev"]} />
          </button>
          <span className={styles.date} aria-live="polite">
            {formatLongDate(date)}
          </span>
          <button
            type="button"
            className={styles["step-button"]}
            aria-label="Día siguiente"
            disabled={!canGoNext}
            onClick={() => changeDate(addDaysIso(date, 1))}
          >
            <ChevronRightIcon className={styles["step-icon"]} />
          </button>
        </div>
      </header>

      {/* Selección de espacio (catálogo real de la comunidad).
          `null` = catálogo en carga: no se pinta nada todavía. */}
      <div className={styles.spaces} role="group" aria-label="Espacios comunes">
        {spaces == null ? null : spaces.length === 0 ? (
          <p className={styles.hint}>Sin espacios disponibles.</p>
        ) : (
          spaces.map((item) => {
            const isActive = item.name === space;
            const detail = [
              item.capacity ? `${item.capacity} plazas` : null,
              item.equipment,
            ]
              .filter(Boolean)
              .join(" · ");
            return (
              <button
                key={item.name}
                type="button"
                className={`${styles.space} ${isActive ? styles["space--active"] : ""}`}
                aria-pressed={isActive}
                onClick={() => changeSpace(item.name)}
              >
                <span className={styles["space-name"]}>{item.name}</span>
                <span className={styles["space-detail"]}>{detail}</span>
              </button>
            );
          })
        )}
      </div>

      {/* Rejilla de turnos: carga, error y contenido con el patrón único.
          Los turnos (y su duración) los decide el backend según el
          horario y el `slot_minutes` del espacio. */}
      <AsyncState
        loading={loading}
        error={error}
        data={data}
        onRetry={execute}
        isEmpty={() => false}
      >
        {(payload) => {
          const occupied = payload.availability.occupied ?? [];
          const slots = payload.availability.slots ?? [];
          if (slots.length === 0) {
            return (
              <p className={styles.hint}>
                Sin turnos disponibles para este día.
              </p>
            );
          }
          return (
            <ul className={styles.slots}>
              {slots.map((slot) => {
                const state = resolveSlot(slot, occupied, ownBookingIds);
                const isSelected =
                  selected?.space_name === space &&
                  selected?.booking_date === date &&
                  selected?.start_time === slot.start_time &&
                  selected?.end_time === slot.end_time;

                return (
                  <li key={slot.start_time} className={styles.slot}>
                    <span className={styles.time}>
                      {slot.start_time.slice(0, 5)} — {slot.end_time.slice(0, 5)}
                    </span>
                    <span className={styles.separator} aria-hidden="true" />
                    <span
                      className={`${styles.state} ${styles[`state--${state}`]}`}
                    >
                      {STATE_LABELS[state]}
                    </span>
                    {state === "free" ? (
                      <button
                        type="button"
                        className={styles.action}
                        aria-pressed={isSelected}
                        onClick={() =>
                          onSelect?.({
                            space_name: space,
                            booking_date: date,
                            start_time: slot.start_time,
                            end_time: slot.end_time,
                          })
                        }
                      >
                        {isSelected ? "Turno elegido" : "Elegir turno"}
                      </button>
                    ) : (
                      <span className={styles.hint}>
                        {state === "mine" ? "Reserva propia" : "Ocupado"}
                      </span>
                    )}
                  </li>
                );
              })}
            </ul>
          );
        }}
      </AsyncState>
    </section>
  );
}
