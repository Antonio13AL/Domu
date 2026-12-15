import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import CalendarIcon from "../../../assets/calendar.svg?react";
import ChevronRightIcon from "../../../assets/chevron_right.svg?react";
import { getAvailability } from "../../../api/bookingsApi.js";
import AsyncState from "../../../components/states/AsyncState.jsx";
import EmptyState from "../../../components/ui/EmptyState.jsx";
import Skeleton from "../../../components/ui/Skeleton.jsx";
import { BOOKING_MAX_ADVANCE_DAYS } from "../../../utils/constants.js";
import { addDaysIso, todayIso } from "../../../utils/formatters.js";
import styles from "./SpaceHoursBoard.module.css";

/** Máximo de chips de hora por tarjeta (el resto se resume en «+n»). */
const MAX_CHIPS = 8;

/**
 * Etiqueta larga en español ("martes, 14 de diciembre").
 *
 * @param {string} iso - Fecha `YYYY-MM-DD`.
 * @returns {string} Fecha formateada con `Intl` (vacío si es inválida).
 */
function longDate(iso) {
  if (typeof iso !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return "";
  const [year, month, day] = iso.split("-").map(Number);
  const date = new Date(year, month - 1, day);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat("es-ES", {
    weekday: "long",
    day: "numeric",
    month: "long",
  }).format(date);
}

/**
 * «Espacios y Turnos Disponibles».
 *
 * @param {Object} props
 * @param {number|string} props.communityId - Comunidad activa.
 * @param {{name: string, capacity?: number, equipment?: string|null, slot_minutes?: number}[]|null} props.spaces
 *   Catálogo real (`useSpacesQuery`): `null` mientras carga.
 * @returns {JSX.Element|null} Sección con las tarjetas o `null` sin catálogo.
 */
export default function SpaceHoursBoard({ communityId, spaces }) {
  const [date, setDate] = useState(todayIso);
  /** Disponibilidad por espacio de una fecha (`null` = en carga). */
  const [payload, setPayload] = useState(null);
  /** Fuerza una nueva consulta tras un fallo (se incrementa en evento). */
  const [retryToken, setRetryToken] = useState(0);

  useEffect(() => {
    if (!communityId || !spaces?.length || !date) return undefined;
    const controller = new AbortController();
    Promise.all(
      spaces.map((item) =>
        getAvailability(
          communityId,
          { space_name: item.name, booking_date: date },
          { signal: controller.signal },
        ).then((data) => [item.name, data?.availability?.slots ?? []]),
      ),
    )
      .then((entries) => {
        if (!controller.signal.aborted) {
          setPayload({
            date,
            bySpace: Object.fromEntries(entries),
            failed: false,
          });
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setPayload({ date, bySpace: {}, failed: true });
        }
      });
    return () => controller.abort();
  }, [communityId, spaces, date, retryToken]);

  const minDate = todayIso();
  const maxDate = addDaysIso(minDate, BOOKING_MAX_ADVANCE_DAYS);
  // "Cargando": sin datos aún o todavía de otra fecha.
  const loading = payload === null || payload.date !== date;
  const failed = Boolean(payload?.failed);

  return (
    <section className={styles.board} aria-labelledby="space-hours-title">
      {/* Cabecera: icono + título a la izquierda; fecha y contador a la derecha. */}
      <header className={styles.header}>
        <div className={styles["header-title"]}>
          <span className={styles["header-icon"]} aria-hidden="true">
            <CalendarIcon />
          </span>
          <h2 id="space-hours-title" className={styles.title}>
            Espacios y Turnos Disponibles
          </h2>
        </div>

        <div className={styles["header-meta"]}>
          <div className={styles.stepper} role="group" aria-label="Día consultado">
            <button
              type="button"
              className={styles["step-button"]}
              aria-label="Día anterior"
              disabled={date <= minDate}
              onClick={() => setDate(addDaysIso(date, -1))}
            >
              <ChevronRightIcon className={styles["step-icon--prev"]} />
            </button>
            <span className={styles.date} aria-live="polite">
              {date === minDate ? `Hoy · ${longDate(date)}` : longDate(date)}
            </span>
            <button
              type="button"
              className={styles["step-button"]}
              aria-label="Día siguiente"
              disabled={date >= maxDate}
              onClick={() => setDate(addDaysIso(date, 1))}
            >
              <ChevronRightIcon className={styles["step-icon"]} />
            </button>
          </div>

          <span className={styles.zones}>
            {spaces?.length ?? 0} ZONAS
          </span>
        </div>
      </header>

      {spaces == null ? (
        <div className={styles.grid}>
          {[0, 1, 2].map((n) => (
            <Skeleton key={n} variant="rect" height="13rem" />
          ))}
        </div>
      ) : (
        <AsyncState
          loading={loading}
          error={
            failed
              ? {
                  code: "AVAILABILITY_ERROR",
                  message: "No se pudo cargar la disponibilidad de los espacios.",
                }
              : null
          }
          data={loading ? null : payload}
          onRetry={() => setRetryToken((value) => value + 1)}
          isEmpty={(value) => !value || Object.keys(value.bySpace).length === 0}
          empty={
            <EmptyState title="Sin espacios para consultar">
              El catálogo de la comunidad está vacío.
            </EmptyState>
          }
        >
          {(value) => (
            <div className={styles.grid}>
              {spaces.map((space) => {
                const slots = value.bySpace[space.name] ?? [];
                const freeSlots = slots.filter((slot) => slot.status === "FREE");
                const free = freeSlots.length;
                const detail = [
                  space.capacity ? `${space.capacity} plazas` : null,
                  space.equipment,
                ]
                  .filter(Boolean)
                  .join(" · ");

                return (
                  <article key={space.name} className={styles.card}>
                    <div className={styles["card-top"]}>
                      <span className={styles["card-heading"]}>
                        <span className={styles["card-icon"]} aria-hidden="true">
                          <CalendarIcon />
                        </span>
                        <span className={styles["card-name"]}>{space.name}</span>
                      </span>
                      <span
                        className={`${styles.pill} ${
                          free > 0 ? styles["pill--free"] : styles["pill--empty"]
                        }`}
                      >
                        <span className={styles["pill-dot"]} aria-hidden="true" />
                        {free > 0
                          ? `${free} ${free === 1 ? "libre" : "libres"}`
                          : "Sin huecos"}
                      </span>
                    </div>

                    <p className={styles["card-count"]}>
                      <strong>{free}</strong>
                      <span>{free === 1 ? "hueco" : "huecos"}</span>
                    </p>
                    <p className={styles["card-detail"]}>
                      {detail || `${slots.length} turnos en el día`}
                    </p>

                    {slots.length === 0 ? (
                      <p className={styles.noSlots}>Sin turnos este día.</p>
                    ) : free === 0 ? (
                      <p className={styles.noSlots}>
                        Sin huecos libres para este día.
                      </p>
                    ) : (
                      <ul className={styles.chips}>
                        {freeSlots.slice(0, MAX_CHIPS).map((slot, index) => (
                          <li
                            key={slot.slot ?? `${slot.start_time}-${index}`}
                            className={styles.chip}
                          >
                            {String(slot.start_time).slice(0, 5)}
                            <span className="sr-only">: libre</span>
                          </li>
                        ))}
                        {freeSlots.length > MAX_CHIPS ? (
                          <li className={styles["chip--more"]}>
                            +{freeSlots.length - MAX_CHIPS}
                          </li>
                        ) : null}
                      </ul>
                    )}

                    <div className={styles["card-foot"]}>
                      <Link className={styles.cta} to="/bookings/new">
                        Reservar
                      </Link>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </AsyncState>
      )}
    </section>
  );
}
