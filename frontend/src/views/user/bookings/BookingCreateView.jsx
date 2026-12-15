import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import ShieldIcon from "../../../assets/shield.svg?react";
import { createBooking, getAvailability } from "../../../api/bookingsApi.js";
import { isApiError } from "../../../api/client.js";
import Alert from "../../../components/ui/Alert.jsx";
import Button from "../../../components/ui/Button.jsx";
import EmptyState from "../../../components/ui/EmptyState.jsx";
import FormField from "../../../components/ui/FormField.jsx";
import Input from "../../../components/ui/Input.jsx";
import Skeleton from "../../../components/ui/Skeleton.jsx";
import Textarea from "../../../components/ui/Textarea.jsx";
import { useDocumentTitle } from "../../../hooks/useDocumentTitle.jsx";
import {
  selectMembership,
  useCommunityStore,
} from "../../../stores/communityStore.js";
import { useUiStore } from "../../../stores/uiStore.js";
import { addDaysIso, todayIso } from "../../../utils/formatters.js";
import {
  overlapsInterval,
  timeToMinutes,
  validateBookingForm,
} from "../../../utils/validators.js";
import AvailabilityGrid from "./AvailabilityGrid.jsx";
import styles from "./BookingCreateView.module.css";
import { getSpaceIcon } from "./spaceIcon.jsx";
import { useSpacesQuery } from "./useSpacesQuery.jsx";

/**
 * Normativa real que aplica el servidor (espejo de `validateBookingForm`
 * y del modelo de reserva): se muestra sin inventar reglas.
 */
const RULES = [
  { label: "Duración", text: "entre 30 minutos y 4 horas por turno." },
  { label: "Antelación", text: "hasta 30 días y sin fechas pasadas." },
  { label: "Cancelación", text: "el vecino cancela mientras esté pendiente." },
];

/**
 * Fecha del resumen en el formato del prototipo («15 Mayo, 2025»).
 *
 * @param {string} iso - Fecha `YYYY-MM-DD`.
 * @returns {string} Fecha legible o «—» si no es válida.
 */
function formatSummaryDate(iso) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return "—";
  const [year, month, day] = iso.split("-").map(Number);
  const monthName = new Intl.DateTimeFormat("es-ES", { month: "long" }).format(
    new Date(year, month - 1, day)
  );
  return `${day} ${monthName.charAt(0).toUpperCase()}${monthName.slice(1)}, ${year}`;
}

/**
 * Formulario de alta de reserva (`/bookings/new`).
 *
 * Réplica de `examples/reservanueva.html` sobre datos reales: tarjetas
 * del catálogo (`GET /spaces/:id`), fecha con los límites del servidor,
 * rejilla de turnos (`GET /bookings/availability`) y resumen en vivo a
 * la derecha. Valida en cliente fechas pasadas, antelación, duración y
 * solapamiento; el servidor devuelve `409` si la franja se ocupó igual.
 *
 * @returns {JSX.Element} Vista de creación con un único `h1`.
 */
export default function BookingCreateView() {
  useDocumentTitle("Nueva reserva");
  const navigate = useNavigate();
  const membership = useCommunityStore(selectMembership);
  const showToast = useUiStore((state) => state.showToast);
  const communityId = membership?.id_community ?? null;

  const [space, setSpace] = useState("");
  /** Catálogo real de espacios. */
  const spaces = useSpacesQuery(communityId);
  // Espacio activo: la elección del usuario si sigue en el catálogo o,
  // al cargar, el primero de la comunidad.
  const activeSpace = spaces?.some((item) => item.name === space)
    ? space
    : (spaces?.[0]?.name ?? "");
  const activeItem = spaces?.find((item) => item.name === activeSpace) ?? null;

  const [date, setDate] = useState(todayIso);
  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");
  const [notes, setNotes] = useState("");
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  /** El último fallo fue un solapamiento del servidor. */
  const [conflict, setConflict] = useState(false);

  /** Contador que fuerza el refresco de la rejilla tras un solapamiento. */
  const [refreshToken, setRefreshToken] = useState(0);

  /** Turno elegido en la rejilla. */
  const selectedSlot =
    start && end
      ? {
          space_name: activeSpace,
          booking_date: date,
          start_time: start,
          end_time: end,
        }
      : null;

  /** Duración del turno elegido en minutos. */
  const duration = start && end ? timeToMinutes(end) - timeToMinutes(start) : null;

  async function handleSubmit(event) {
    event.preventDefault();
    if (submitting || !communityId) return;

    // Sin espacio o sin turno no tiene sentido validar el resto: se avisa
    // en el bloque correspondiente y no se envía nada.
    if (!activeSpace) {
      setErrors({ space_name: "Selecciona un espacio." });
      setFormError(null);
      return;
    }
    if (!start || !end) {
      setErrors({ start_time: "Elige un turno disponible." });
      setFormError(null);
      return;
    }

    // Reglas de cliente: fecha (pasada/antelación) y duración.
    const clientErrors = validateBookingForm({
      booking_date: date,
      start_time: start,
      end_time: end,
    });
    setErrors(clientErrors);
    setFormError(null);
    setConflict(false);
    if (Object.keys(clientErrors).length > 0) return;

    setSubmitting(true);
    try {
      // Solapamiento en cliente: se contrasta con la disponibilidad
      // vigente antes de enviar.
      const { availability } = await getAvailability(communityId, {
        space_name: activeSpace,
        booking_date: date,
      });
      if (overlapsInterval(start, end, availability.occupied)) {
        setFormError(
          "Esa franja ya está ocupada. Elige otro turno en la rejilla."
        );
        return;
      }

      const { booking } = await createBooking(communityId, {
        space_name: activeSpace,
        booking_date: date,
        start_time: start,
        end_time: end,
        notes: notes.trim() || null,
      });
      showToast({
        message: `Reserva #${booking.id_booking} creada`,
        type: "success",
      });
      navigate("/bookings");
    } catch (error) {
      const message = isApiError(error)
        ? error.message
        : "No se pudo crear la reserva.";
      // Un 409 con `CONFLICT` significa que la hora se ocupó entre la
      // comprobación de cliente y el envío.
      const isConflict =
        isApiError(error) && (error.code === "CONFLICT" || error.status === 409);

      setFormError(message);
      setConflict(isConflict);
      if (isConflict) setRefreshToken((value) => value + 1);
    } finally {
      setSubmitting(false);
    }
  }

  if (!communityId) {
    return (
      <section className={styles.view}>
        <h1 className={styles.title}>Nueva Reserva de Instalación</h1>
        <EmptyState title="Sin comunidad asignada">
          Tu cuenta no tiene una comunidad activa. Pide una invitación al
          presidente para reservar espacios.
        </EmptyState>
      </section>
    );
  }

  // Catálogo cargado y vacío: no hay nada reservable en la comunidad.
  if (spaces && spaces.length === 0) {
    return (
      <section className={styles.view}>
        <h1 className={styles.title}>Nueva Reserva de Instalación</h1>
        <EmptyState title="Sin espacios disponibles">
          Tu comunidad todavía no tiene espacios comunes en el catálogo.
          Pide al presidente que los dé de alta.
        </EmptyState>
      </section>
    );
  }

  return (
    <section className={styles.view} aria-labelledby="booking-create-title">
      <Link className={styles.back} to="/bookings">
        ← Volver a Reservas
      </Link>

      <header className={styles.header}>
        <div className={styles["header-text"]}>
          <p className={styles.eyebrow}>
            <span className={styles.dot} aria-hidden="true" />
            Instalaciones comunitarias
            <span className={styles.separator} aria-hidden="true">
              /
            </span>
            <span className={styles.scope}>Nueva reserva</span>
          </p>
          <h1 id="booking-create-title" className={styles.title}>
            Nueva Reserva de Instalación
          </h1>
        </div>
        <span className={styles["status-pill"]}>
          <span className={styles["status-dot"]} aria-hidden="true" />
          Sistema de reservas activo
        </span>
      </header>

      {/* Formulario a la izquierda y resumen/normativa a la derecha. */}
      <form className={styles.layout} onSubmit={handleSubmit} noValidate>
        <div className={styles["layout-main"]}>
          <div className={styles.card}>
            {formError ? (
              <Alert
                variant="danger"
                title={
                  conflict
                    ? "La franja ya está ocupada"
                    : "No se pudo crear la reserva"
                }
              >
                {formError}
                {conflict ? (
                  <p className={styles["conflict-hint"]}>
                    La rejilla se ha actualizado con las reservas vigentes:
                    revisa los turnos libres y elige otro.
                  </p>
                ) : null}
              </Alert>
            ) : null}

            {/* 1. Selección de instalación (tarjetas del catálogo). */}
            <section className={styles.step} aria-labelledby="step-facility">
              <div className={styles["step-head"]}>
                <div className={styles["step-title"]}>
                  <span className={styles["step-number"]} aria-hidden="true">
                    1
                  </span>
                  <h2 id="step-facility" className={styles["step-heading"]}>
                    Selección de Instalación
                  </h2>
                </div>
                <span className={styles["step-meta"]}>
                  {spaces?.length ?? 0} espacios disponibles
                </span>
              </div>

              {spaces === null ? (
                <div className={styles.facilities}>
                  {[0, 1, 2].map((n) => (
                    <Skeleton key={n} variant="rect" height="7.5rem" />
                  ))}
                </div>
              ) : (
                <div
                  className={styles.facilities}
                  role="radiogroup"
                  aria-label="Espacios disponibles"
                >
                  {spaces.map((item) => {
                    const Icon = getSpaceIcon(item.name);
                    const isActive = item.name === activeSpace;
                    return (
                      <button
                        key={item.name}
                        type="button"
                        role="radio"
                        aria-checked={isActive}
                        className={`${styles.facility} ${
                          isActive ? styles["facility--active"] : ""
                        }`}
                        onClick={() => setSpace(item.name)}
                      >
                        <span className={styles["facility-top"]}>
                          <span
                            className={`${styles["facility-icon"]} ${
                              isActive
                                ? styles["facility-icon--active"]
                                : ""
                            }`}
                            aria-hidden="true"
                          >
                            <Icon />
                          </span>
                          {isActive ? (
                            <span
                              className={styles["facility-check"]}
                              aria-hidden="true"
                            >
                              ✓
                            </span>
                          ) : null}
                        </span>
                        <span className={styles["facility-name"]}>
                          {item.name}
                        </span>
                        <span className={styles["facility-detail"]}>
                          {item.equipment || "Espacio común"}
                          {item.capacity ? ` · ${item.capacity} plazas` : ""}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}

              {errors.space_name ? (
                <p className={styles.error} role="alert">
                  {errors.space_name}
                </p>
              ) : null}
            </section>

            <hr className={styles.divider} />

            {/* 2. Fecha y franja horaria (rejilla del servidor). */}
            <section className={styles.step} aria-labelledby="step-slot">
              <div className={styles["step-head"]}>
                <div className={styles["step-title"]}>
                  <span className={styles["step-number"]} aria-hidden="true">
                    2
                  </span>
                  <h2 id="step-slot" className={styles["step-heading"]}>
                    Fecha y Franja Horaria
                  </h2>
                </div>
                <span className={styles["step-meta"]}>
                  {activeItem?.slot_minutes
                    ? `Turnos de ${activeItem.slot_minutes} min`
                    : "Turnos del día"}
                </span>
              </div>

              <div className={styles["date-slot"]}>
                <FormField
                  label="Fecha"
                  required
                  error={errors.booking_date}
                  hint="De hoy hasta 30 días por delante."
                  className={styles["date-field"]}
                >
                  {(field) => (
                    <Input
                      {...field}
                      type="date"
                      value={date}
                      min={todayIso()}
                      max={addDaysIso(todayIso(), 30)}
                      onChange={(event) => setDate(event.target.value)}
                    />
                  )}
                </FormField>

                <div className={styles["slots-field"]}>
                  <AvailabilityGrid
                    communityId={communityId}
                    space={activeSpace}
                    date={date}
                    refreshToken={refreshToken}
                    selected={selectedSlot}
                    onSelect={(slot) => {
                      setStart(slot.start_time);
                      setEnd(slot.end_time);
                    }}
                  />
                  {errors.start_time ? (
                    <p className={styles.error} role="alert">
                      {errors.start_time}
                    </p>
                  ) : null}
                </div>
              </div>
            </section>

            <hr className={styles.divider} />

            {/* 3. Notas. */}
            <section className={styles.step} aria-labelledby="step-notes">
              <div className={styles["step-head"]}>
                <div className={styles["step-title"]}>
                  <span className={styles["step-number"]} aria-hidden="true">
                    3
                  </span>
                  <h2 id="step-notes" className={styles["step-heading"]}>
                    Notas
                  </h2>
                </div>
                <span className={styles["step-meta"]}>
                  Descripción / Comentario
                </span>
              </div>

              <FormField
                label="Descripción / Comentario"
                hint="Opcional: indicaciones para la limpieza o el acceso."
              >
                {(field) => (
                  <Textarea
                    {...field}
                    rows={4}
                    value={notes}
                    maxLength={65535}
                    placeholder="Añade cualquier detalle, comentario o requerimiento para tu reserva (opcional)..."
                    onChange={(event) => setNotes(event.target.value)}
                  />
                )}
              </FormField>
            </section>
          </div>
        </div>

        {/* Columna derecha: resumen en vivo y normativa real. */}
        <aside className={styles["layout-side"]}>
          <div className={styles.panel}>
            <h2 className={styles["panel-title"]}>Resumen de Reserva</h2>
            <dl className={styles.summary}>
              <div className={styles["summary-row"]}>
                <dt>Instalación</dt>
                <dd>{activeSpace || "—"}</dd>
              </div>
              <div className={styles["summary-row"]}>
                <dt>Fecha</dt>
                <dd>{formatSummaryDate(date)}</dd>
              </div>
              <div className={styles["summary-row"]}>
                <dt>Hora</dt>
                <dd className={styles.mono}>
                  {start && end
                    ? `${start} - ${end} (${duration} min)`
                    : "—"}
                </dd>
              </div>
              {activeItem?.weekly_quota ? (
                <div className={styles["summary-row"]}>
                  <dt>Cupo semanal</dt>
                  <dd>
                    <span className={styles.quota}>
                      {activeItem.weekly_quota} por semana
                    </span>
                  </dd>
                </div>
              ) : null}
            </dl>

            <div className={styles["panel-actions"]}>
              <Button type="submit" fullWidth disabled={submitting}>
                {submitting ? "Creando reserva…" : "Confirmar Reserva"}
              </Button>
              <p className={styles["panel-note"]}>
                La reserva nace pendiente de aprobación del presidente.
              </p>
            </div>
          </div>

          <div className={styles.panel}>
            <div className={styles["panel-head"]}>
              <ShieldIcon className={styles["panel-icon"]} aria-hidden="true" />
              <h3 className={styles["panel-subtitle"]}>
                Normativa y Límites de Uso
              </h3>
            </div>
            <p className={styles["panel-meta"]}>REGLAS DE USO</p>
            <ul className={styles.rules}>
              {RULES.map((rule) => (
                <li key={rule.label} className={styles["rule"]}>
                  <span className={styles["rule-dot"]} aria-hidden="true" />
                  <span className={styles["rule-text"]}>
                    <strong>{rule.label}:</strong> {rule.text}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </aside>
      </form>
    </section>
  );
}
