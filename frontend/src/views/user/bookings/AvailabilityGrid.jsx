import { useCallback, useEffect, useState } from "react";
import ChevronRightIcon from "../../../assets/chevron_right.svg?react";
import { getAvailability } from "../../../api/bookingsApi.js";
import AsyncState from "../../../components/states/AsyncState.jsx";
import { useApi } from "../../../hooks/useApi.jsx";
import {
  BOOKING_DAY_END,
  BOOKING_DAY_START,
  BOOKING_MAX_ADVANCE_DAYS,
  BOOKING_SLOT_MINUTES,
  BOOKING_SPACES,
} from "../../../utils/constants.js";
import styles from "./AvailabilityGrid.module.css";

/**
 * Minutos desde medianoche de una cadena `HH:mm`.
 *
 * @param {string} time - Hora del backend (`HH:mm` o `HH:mm:ss`).
 * @returns {number} Minutos.
 */
function toMinutes(time) {
  const [hours, minutes] = time.split(":").map(Number);
  return hours * 60 + minutes;
}

/**
 * Cadena `HH:mm` a partir de minutos desde medianoche.
 *
 * @param {number} totalMinutes - Minutos.
 * @returns {string} Hora con relleno de ceros.
 */
function toTime(totalMinutes) {
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}`;
}

/**
 * Turnos del día: de `BOOKING_DAY_START` a `BOOKING_DAY_END` en pasos de
 * `BOOKING_SLOT_MINUTES`; solo se emiten los que caben enteros.
 *
 * @type {{start: string, end: string}[]}
 */
const DAY_SLOTS = (() => {
  const start = toMinutes(BOOKING_DAY_START);
  const end = toMinutes(BOOKING_DAY_END);
  const step = BOOKING_SLOT_MINUTES;
  const slots = [];
  for (let from = start; from + step <= end; from += step) {
    slots.push({ start: toTime(from), end: toTime(from + step) });
  }
  return slots;
})();

/**
 * Fecha local en formato `YYYY-MM-DD`.
 *
 * @param {Date} date - Fecha.
 * @returns {string} Fecha ISO de calendario.
 */
function toIsoDate(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

/** Hoy en `YYYY-MM-DD` (hora local, sin desfases de zona horaria). */
function todayIso() {
  return toIsoDate(new Date());
}

/**
 * Suma días a una fecha ISO sin desfases de zona horaria.
 *
 * @param {string} iso - Fecha `YYYY-MM-DD`.
 * @param {number} days - Días a sumar (pueden ser negativos).
 * @returns {string} Fecha resultante.
 */
function addDays(iso, days) {
  const [year, month, day] = iso.split("-").map(Number);
  return toIsoDate(new Date(year, month - 1, day + days));
}

/**
 * Etiqueta larga en español ("martes, 14 de diciembre").
 *
 * @param {string} iso - Fecha `YYYY-MM-DD`.
 * @returns {string} Fecha formateada con `Intl`.
 */
function formatLongDate(iso) {
  const [year, month, day] = iso.split("-").map(Number);
  return new Intl.DateTimeFormat("es-ES", {
    weekday: "long",
    day: "numeric",
    month: "long",
  }).format(new Date(year, month - 1, day));
}

/**
 * Estado de un turno frente a las franjas ocupadas del día.
 *
 * @param {{start: string, end: string}} slot - Turno de la rejilla.
 * @param {{id_booking: number, start_time: string, end_time: string}[]} occupied - Franjas ocupadas.
 * @param {number[]} ownBookingIds - Identificadores de las reservas propias.
 * @returns {"free"|"mine"|"busy"} Estado del turno.
 */
function resolveSlot(slot, occupied, ownBookingIds) {
  const from = toMinutes(slot.start);
  const to = toMinutes(slot.end);
  const clash = occupied.find(
    (item) => from < toMinutes(item.end_time) && toMinutes(item.start_time) < to,
  );
  if (!clash) return "free";
  return ownBookingIds.includes(clash.id_booking) ? "mine" : "busy";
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
 * Elige espacio (catálogo `BOOKING_SPACES`) y día (de hoy a 30 días
 * por delante), consulta `GET /bookings/availability` y pinta la rejilla
 * de turnos del día marcando cada uno como libre, ocupado o como la
 * reserva propia. Un turno libre se puede elegir: la selección se
 * comunica al contenedor mediante `onSelect` (el alta llega con el
 * formulario de reserva).
 *
 * @param {Object} props
 * @param {number|string} props.communityId - Comunidad activa.
 * @param {number[]} [props.ownBookingIds] - Reservas propias (para resaltarlas).
 * @param {{space_name: string, booking_date: string, start_time: string, end_time: string}|null} [props.selected] - Turno elegido.
 * @param {(slot: object) => void} [props.onSelect] - Callback de selección.
 * @returns {JSX.Element} Sección de disponibilidad con su `h2`.
 */
export default function AvailabilityGrid({
  communityId,
  ownBookingIds = [],
  selected = null,
  onSelect,
}) {
  const [space, setSpace] = useState(BOOKING_SPACES[0].name);
  const [date, setDate] = useState(todayIso);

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
  // identidad estable, así que `space` y `date` deben figurar en las
  // dependencias (useApi cancela la petición anterior).
  useEffect(() => {
    if (!communityId) return;
    execute();
  }, [communityId, space, date, execute]);

  const minDate = todayIso();
  const maxDate = addDays(minDate, BOOKING_MAX_ADVANCE_DAYS);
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

        {/* Navegación de días: de hoy a hoy + 30. */}
        <div className={styles.stepper}>
          <button
            type="button"
            className={styles["step-button"]}
            aria-label="Día anterior"
            disabled={!canGoPrev}
            onClick={() => setDate((current) => addDays(current, -1))}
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
            onClick={() => setDate((current) => addDays(current, 1))}
          >
            <ChevronRightIcon className={styles["step-icon"]} />
          </button>
        </div>
      </header>

      {/* Selección de espacio (catálogo de la comunidad). */}
      <div className={styles.spaces} role="group" aria-label="Espacios comunes">
        {BOOKING_SPACES.map((item) => {
          const isActive = item.name === space;
          return (
            <button
              key={item.name}
              type="button"
              className={`${styles.space} ${isActive ? styles["space--active"] : ""}`}
              aria-pressed={isActive}
              onClick={() => setSpace(item.name)}
            >
              <span className={styles["space-name"]}>{item.name}</span>
              <span className={styles["space-detail"]}>{item.detail}</span>
            </button>
          );
        })}
      </div>

      {/* Rejilla de turnos: carga, error y contenido con el patrón único.
          Nunca hay "lista vacía": sin franjas ocupadas todo está libre. */}
      <AsyncState
        loading={loading}
        error={error}
        data={data}
        onRetry={execute}
        isEmpty={() => false}
      >
        {(payload) => {
          const occupied = payload.availability.occupied;
          return (
            <ul className={styles.slots}>
              {DAY_SLOTS.map((slot) => {
                const state = resolveSlot(slot, occupied, ownBookingIds);
                const isSelected =
                  selected?.space_name === space &&
                  selected?.booking_date === date &&
                  selected?.start_time === slot.start &&
                  selected?.end_time === slot.end;

                return (
                  <li key={slot.start} className={styles.slot}>
                    <span className={styles.time}>
                      {slot.start} — {slot.end}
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
                            start_time: slot.start,
                            end_time: slot.end,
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
