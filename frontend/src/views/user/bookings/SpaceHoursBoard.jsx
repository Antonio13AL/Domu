import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import CalendarIcon from "../../../assets/calendar.svg?react";
import ChevronRightIcon from "../../../assets/chevron_right.svg?react";
import { getAvailability } from "../../../api/bookingsApi.js";
import AsyncState from "../../../components/states/AsyncState.jsx";
import Badge from "../../../components/ui/Badge.jsx";
import EmptyState from "../../../components/ui/EmptyState.jsx";
import Skeleton from "../../../components/ui/Skeleton.jsx";
import StatCard from "../../../components/ui/StatCard.jsx";
import { BOOKING_MAX_ADVANCE_DAYS } from "../../../utils/constants.js";
import { addDaysIso, todayIso } from "../../../utils/formatters.js";
import styles from "./SpaceHoursBoard.module.css";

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
 * Tarjetas de disponibilidad por espacio (sección del listado `/bookings`).
 *
 * Sustituye a la rejilla de selección en el listado: aquí no se crea
 * la reserva (ese flujo vive en `/bookings/new`), se consulta. Una
 * tarjeta `StatCard` por espacio —al estilo de la fila de indicadores
 * del panel— con todas las horas del día elegido: libres en verde y
 * ocupadas en un gris apagado, el recuento de huecos en el badge y
 * un enlace "Reservar" que abre el alta.
 *
 * Una consulta de disponibilidad por espacio para la fecha elegida
 * (stepper de hoy a +30 días), cancelada con `AbortController` al
 * cambiar de día o desmontar. `setPayload` solo se llama en callbacks
 * asíncronos (regla `react-hooks/set-state-in-effect`); para mostrar
 * "cargando" se compara `payload.date` con la fecha pedida.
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
      <header className={styles.header}>
        <div className={styles["header-text"]}>
          <h2 id="space-hours-title" className={styles.title}>
            Disponibilidad por espacio
          </h2>
          <p className={styles.lead}>
            Horas libres y ocupadas de cada espacio. Para crear la reserva,
            entra en "Reservar" de su tarjeta.
          </p>
        </div>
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
      </header>

      {/* Leyenda: el color no comunica solo — el badge de cada tarjeta
          y el texto oculto de cada hora refuerzan el estado. */}
      <ul className={styles.legend} aria-label="Significado de las horas">
        <li className={styles["legend-item"]}>
          <span className={`${styles.dot} ${styles.dotFree}`} aria-hidden="true" />
          Hora libre
        </li>
        <li className={styles["legend-item"]}>
          <span className={`${styles.dot} ${styles.dotBusy}`} aria-hidden="true" />
          Hora ocupada
        </li>
      </ul>

      {spaces == null ? (
        <div className={styles.grid}>
          {[0, 1, 2, 3].map((n) => (
            <Skeleton key={n} variant="rect" height="11rem" />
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
                const free = slots.filter(
                  (slot) => slot.status === "FREE",
                ).length;
                const detail = [
                  space.capacity ? `${space.capacity} plazas` : null,
                  space.equipment,
                ]
                  .filter(Boolean)
                  .join(" · ");
                return (
                  <StatCard
                    key={space.name}
                    className={styles.card}
                    icon={<CalendarIcon width={16} height={16} />}
                    label={space.name}
                    badge={
                      <Badge variant={free > 0 ? "success" : "neutral"} dot>
                        {free > 0 ? `${free} libres` : "Sin huecos"}
                      </Badge>
                    }
                    value={free}
                    unit={free === 1 ? "hueco" : "huecos"}
                    context={detail || `${slots.length} turnos en el día`}
                    footer={
                      <Link className={styles.cta} to="/bookings/new">
                        Reservar
                      </Link>
                    }
                  >
                    {slots.length === 0 ? (
                      <p className={styles.noSlots}>Sin turnos este día.</p>
                    ) : (
                      <ul className={styles.hours}>
                        {slots.map((slot) => {
                          const isFree = slot.status === "FREE";
                          return (
                            <li
                              key={slot.slot ?? slot.start_time}
                              className={`${styles.hour} ${
                                isFree
                                  ? styles["hour--free"]
                                  : styles["hour--busy"]
                              }`}
                            >
                              {slot.start_time.slice(0, 5)}
                              <span className="sr-only">
                                {isFree ? ": libre" : ": ocupada"}
                              </span>
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </StatCard>
                );
              })}
            </div>
          )}
        </AsyncState>
      )}
    </section>
  );
}
