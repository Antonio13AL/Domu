import { useCallback, useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { getBooking, getAvailability, updateBooking } from "../../../api/bookingsApi.js";;;
import AsyncState from "../../../components/states/AsyncState.jsx";
import Alert from "../../../components/ui/Alert.jsx";
import Badge from "../../../components/ui/Badge.jsx";
import Skeleton from "../../../components/ui/Skeleton.jsx";
import { useApi } from "../../../hooks/useApi.jsx";
import { useAuth } from "../../../hooks/useAuth.jsx";
import { useDocumentTitle } from "../../../hooks/useDocumentTitle.jsx";
import {
  selectMembership,
  useCommunityStore,
} from "../../../stores/communityStore.js";
import { formatDateTime, getBookingStatusLabel, addDaysIso, toLocalSchedule, toUtcSchedule, todayIso, formatDate } from "../../../utils/formatters.js";;;
import { ROLES } from "../../../utils/permissions.js";
import { hasStarted } from "../../../utils/bookingTime.js";
import styles from "./BookingEditView.module.css";
import { useSpacesQuery } from "../../../hooks/useSpacesQuery.jsx";
import ShieldIcon from "../../../assets/shield.svg?react";
import Button from "../../../components/ui/Button.jsx";
import { isApiError } from "../../../api/client.js";
import FormField from "../../../components/ui/FormField.jsx";
import Textarea from "../../../components/ui/Textarea.jsx";
import { useUiStore } from "../../../stores/uiStore.js";
import {
  overlapsInterval,
  timeToMinutes,
  validateBookingForm,
} from "../../../utils/validators.js";

/** Variante de `Badge` por estado (espejo del listado). */
const STATUS_VARIANTS = Object.freeze({
  IN_PROGRESS: "info",
  COMPLETED: "success",
  CANCELLED: "neutral",
});

/**
 * Formulario de edición de una reserva (`/bookings/:bookingId/edit`).
 *
 * @returns {JSX.Element} Vista de edición con un único `h1`.
 */
export default function BookingEditView() {
  useDocumentTitle("Editar reserva");
  const { bookingId } = useParams();
  const membership = useCommunityStore(selectMembership);
  const communityId = membership?.id_community ?? null;
  const { user, role } = useAuth();
  const isPresident = role === ROLES.PRESIDENT;
  /** Catálogo real de espacios (bloque 1). */
  const spaces = useSpacesQuery(communityId);

  const fetchBooking = useCallback((options, id) => getBooking(id, options), []);
  const { data, loading, error, execute } = useApi(fetchBooking, {
    immediate: false,
  });
  useEffect(() => {
    execute(bookingId);
  }, [bookingId, execute]);
  /**
   * Reserva más reciente: la última respuesta del `PATCH` (indexada por id).
   */
  const [saved, setSaved] = useState(null);
  const rawBooking =
    saved && String(saved.id) === String(bookingId)
      ? saved.booking
      : (data?.booking ?? null);
  // Estándar de fechas: UTC del backend → hora local.
  const booking = rawBooking
    ? toLocalSchedule(rawBooking, { dateKey: "booking_date" })
    : null;
  const isOwn = Boolean(booking && user && booking.id_user === user.id_user);

  return (
    <section className={styles.view} aria-labelledby="booking-edit-title">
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
            <span className={styles.scope}>Editar reserva</span>
          </p>
          <div className={styles.titleRow}>
            <h1 id="booking-edit-title" className={styles.title}>
              Editar Reserva #{booking?.reference ?? bookingId}
            </h1>
            {booking ? (
              <Badge variant={STATUS_VARIANTS[booking.status] ?? "neutral"} dot>
                {getBookingStatusLabel(booking.status)}
              </Badge>
            ) : null}
          </div>
        </div>
        {booking?.updated_at ? (
          <span className={styles.updated}>
            Última actualización: {formatDateTime(booking.updated_at) ?? "—"}
          </span>
        ) : null}
      </header>
      <AsyncState
        loading={loading}
        error={error}
        data={booking}
        onRetry={() => execute(bookingId)}
        isEmpty={() => false}
        skeleton={
          <div className={styles.states}>
            <Skeleton variant="rect" height="12rem" />
            <Skeleton variant="rect" height="20rem" />
          </div>
        }
      >
        {(raw) => {
          // Estándar de fechas: UTC del backend → hora local.
          const current = toLocalSchedule(raw, { dateKey: "booking_date" });
          const active = current.status === "IN_PROGRESS";
          const allowed = Boolean(
            active && (isOwn || isPresident) && !hasStarted(current),
          );
          // Fuera de la ventana de edición: solo aviso, sin formulario.
          if (!allowed) {
            return (
              <Alert variant="warning" title="Edición no disponible">
                {!active
                  ? `Esta reserva está ${getBookingStatusLabel(
                      current.status,
                    ).toLowerCase()}: solo se pueden editar reservas en curso.`
                  : hasStarted(current)
                    ? "Esta reserva ya ha empezado: solo se pueden editar reservas antes de su hora de inicio."
                    : "Solo la persona autorizada o el presidente pueden editar esta reserva."}
              </Alert>
            );
          }
          return (
            <BookingEditForm
              key={current.id_booking}
              booking={current}
              spaces={spaces}
              communityId={communityId}
              onSaved={(updated) =>
                setSaved({ id: updated.id_booking, booking: updated })
              }
            />
          );
        }}
      </AsyncState>
    </section>
  );
}

/* ---- StepHead (inlineado: componente de un solo uso) ---- */
/**
 * Cabecera numerada de un bloque del formulario de reserva.
 *
 * @param {Object} props
 * @param {number|string} props.step - Número del bloque (1, 2, 3…).
 * @param {string} props.id - Identificador del `h2` (para `aria-labelledby`).
 * @param {string} props.title - Título del bloque.
 * @param {string} props.subtitle - Subtítulo descriptivo.
 * @param {string} [props.meta] - Metadato a la derecha (si no hay acción).
 * @param {import('react').ReactNode} [props.action] - Acción a la derecha; sustituye al metadato cuando está presente.
 * @returns {JSX.Element} Cabecera del bloque.
 */
function StepHead({ step, id, title, subtitle, meta, action }) {
  return (
    <div className={styles.head}>
      <div className={styles["step-titleRow"]}>
        <span className={styles.number} aria-hidden="true">
          {step}
        </span>
        <div className={styles.text}>
          <h2 id={id} className={styles["step-title"]}>
            {title}
          </h2>
          <p className={styles.subtitle}>{subtitle}</p>
        </div>
      </div>
      {action ?? (meta ? <span className={styles.meta}>{meta}</span> : null)}
    </div>
  );
}

/* ---- SlotTable (inlineado: componente de un solo uso) ---- */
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
function SlotTable({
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

  // La consulta sigue al espacio, a la fecha y a `refreshToken` (la identidad de `execute` es estable). Sin espacio o sin fecha no se pide nada.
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
          <p id="edit-date-error" className={styles["slot-error"]} role="alert">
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
                    // Turno de hoy ya iniciado: no se puede elegir (mismo criterio que la rejilla del alta).
                    const past =
                      !busy &&
                      hasStarted({
                        booking_date: date,
                        start_time: slot.start_time,
                      });
                    const isCurrent = Boolean(
                      currentSlot &&
                        currentSlot.start_time === start &&
                        currentSlot.end_time === end
                    );
                    const isSelected =
                      !busy &&
                      !past &&
                      Boolean(
                        selected &&
                          selected.start_time === start &&
                          selected.end_time === end
                      );
                    const duration = toMinutes(end) - toMinutes(start);
                    const badge = busy
                      ? { label: "Ocupado", className: styles["badge--busy"] }
                      : past
                        ? { label: "Pasado", className: styles["badge--busy"] }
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
                      busy || past ? styles["row--busy"] : null,
                      isSelected ? styles["row--selected"] : null,
                    ]
                      .filter(Boolean)
                      .join(" ");
                    const timeClasses = [
                      styles.time,
                      busy ? styles["time--busy"] : null,
                      past ? styles["time--past"] : null,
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
                          {busy || past ? (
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

/* ---- SpaceSwapSection (inlineado: componente de un solo uso) ---- */
/**
 * Bloque 1 del editable: espacio actual de la reserva y selector de una alternativa.
 *
 * @param {Object} props
 * @param {object[]|null} props.spaces - Catálogo de espacios (`null` mientras carga).
 * @param {string} props.value - Nombre del espacio seleccionado.
 * @param {(name: string) => void} props.onChange - Cambio de espacio.
 * @param {boolean} [props.disabled=false] - Bloquea el selector (reserva no editable).
 * @returns {JSX.Element} Sección «Espacio Común de la Reserva».
 */
function SpaceSwapSection({
  spaces,
  value,
  onChange,
  disabled = false,
}) {
  const [open, setOpen] = useState(false);
  const active = spaces?.find((item) => item.name === value) ?? null;

  return (
    <section className={styles.block} aria-labelledby="edit-facility">
      <StepHead
        step={1}
        id="edit-facility"
        title="Espacio Común de la Reserva"
        subtitle="Instalación comunitaria asignada actualmente"
        action={
          disabled ? null : (
            <button
              type="button"
              className={styles.swap}
              aria-expanded={open}
              onClick={() => setOpen((prev) => !prev)}
            >
              <span className={styles.swapIcon} aria-hidden="true">
                ⇄
              </span>
              {open ? "Ocultar selector" : "Cambiar espacio"}
            </button>
          )
        }
      />
      {/* Tarjeta con los datos actuales de la reserva. */}
      <div className={styles.current}>
        <div className={styles.cell}>
          <p className={styles.cellLabel}>Instalación</p>
          <p className={styles.cellValue}>{value || "—"}</p>
        </div>
        <div className={styles.cell}>
          <p className={styles.cellLabel}>Características</p>
          <p className={styles.cellDetail}>
            {active?.equipment || "Sin equipamiento anotado"}
          </p>
        </div>
        <div className={styles.cell}>
          <p className={styles.cellLabel}>Aforo</p>
          <p className={styles.cellDetail}>
            {active?.capacity ? `${active.capacity} plazas` : "—"}
          </p>
        </div>
      </div>
      {/* Selector desplegable de una instalación alternativa. */}
      {open && !disabled ? (
        <div className={styles.panel}>
          <p className={styles.panelTitle}>
            Selecciona una instalación alternativa:
          </p>
          {spaces === null ? (
            <div className={styles.options}>
              {[0, 1, 2].map((n) => (
                <Skeleton key={n} variant="rect" height="4.5rem" />
              ))}
            </div>
          ) : spaces.length === 0 ? (
            <p className={styles.panelEmpty}>
              Sin espacios disponibles en el catálogo.
            </p>
          ) : (
            <div
              className={styles.options}
              role="radiogroup"
              aria-label="Instalaciones alternativas"
            >
              {spaces.map((item) => {
                const isActive = item.name === value;
                return (
                  <button
                    key={item.name}
                    type="button"
                    role="radio"
                    aria-checked={isActive}
                    className={[
                      styles.option,
                      isActive ? styles["option--active"] : null,
                    ]
                      .filter(Boolean)
                      .join(" ")}
                    onClick={() => onChange(item.name)}
                  >
                    <span className={styles.optionName}>{item.name}</span>
                    <span className={styles.optionDetail}>
                      {item.equipment || "Espacio común"}
                      {item.capacity ? ` · ${item.capacity} plazas` : ""}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      ) : null}
    </section>
  );
}

/* ---- ChangeSummary (inlineado: componente de un solo uso) ---- */
/**
 * Columna derecha del editable: comparativa de cambios, acciones y política.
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
function ChangeSummary({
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
      <div className={styles["aside-panel"]}>
        <h2 className={styles["aside-panel-title"]}>
          Comparativa de Cambios
        </h2>
        <div className={styles.group}>
          <dl className={styles.summary}>
            <div className={styles["summary-row"]}>
              <dt>Instalación</dt>
              <dd className={styles.value}>{space || "—"}</dd>
            </div>
            <div className={styles["summary-row"]}>
              <dt>Fecha</dt>
              <dd className={`${styles.value} ${styles.mono}`}>
                {formatDate(date) || "—"}
              </dd>
            </div>
            <div className={styles["summary-row"]}>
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
      <div className={styles["aside-panel"]}>
        <div className={styles.policyHead}>
          <ShieldIcon className={styles.policyIcon} aria-hidden="true" />
          <h3 className={styles.policyTitle}>Política de Modificación</h3>
        </div>
        <p className={styles.policyText}>
          Los cambios de horario o instalación se aplican mientras la
          reserva esté <strong>en curso</strong> y{" "}
          <strong>no haya empezado</strong>; la nueva franja se
          comprueba contra las reservas vigentes.
        </p>
      </div>
    </aside>
  );
}

/* ---- BookingEditForm (inlineado: componente de un solo uso) ---- */
/**
 * Formulario de edición de una reserva.
 *
 * @param {Object} props
 * @param {object} props.booking - Reserva cargada (fuente de la copia original).
 * @param {object[]|null} props.spaces - Catálogo de espacios de la comunidad.
 * @param {number|string|null} props.communityId - Comunidad activa.
 * @param {(booking: object) => void} props.onSaved - Entrega la reserva actualizada al contenedor.
 * @returns {JSX.Element} Formulario con bloques 1–3 y columna de comparativa.
 */
function BookingEditForm({
  booking,
  spaces,
  communityId,
  onSaved,
}) {
  const showToast = useUiStore((state) => state.showToast);

  /** Estado inicial = reserva servida (el componente se monta por `key`). */
  const [space, setSpace] = useState(() => booking.space_name);
  const [date, setDate] = useState(() => booking.booking_date);
  const [start, setStart] = useState(() =>
    String(booking.start_time).slice(0, 5)
  );
  const [end, setEnd] = useState(() => String(booking.end_time).slice(0, 5));
  const [notes, setNotes] = useState(() => booking.notes ?? "");
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState(null);
  const [conflict, setConflict] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [refreshToken, setRefreshToken] = useState(0);

  /** Copia original: base de la comparativa, el envío y el descarte. */
  const original = {
    space_name: booking.space_name,
    booking_date: booking.booking_date,
    start_time: String(booking.start_time).slice(0, 5),
    end_time: String(booking.end_time).slice(0, 5),
    notes: booking.notes ?? "",
  };
  const originalSlot = {
    start_time: original.start_time,
    end_time: original.end_time,
  };
  const slotChanged =
    start !== original.start_time || end !== original.end_time;
  const newSlot = slotChanged ? { start_time: start, end_time: end } : null;
  /** La franja guardada solo es «actual» si fecha y espacio no cambian. */
  const currentSlot =
    date === original.booking_date && space === original.space_name
      ? originalSlot
      : null;
  const dirty =
    space !== original.space_name ||
    date !== original.booking_date ||
    slotChanged ||
    notes !== original.notes;
  const slotError = errors.start_time ?? errors.end_time ?? null;

  /** Envía solo los campos modificados. */
  async function handleSubmit(event) {
    event.preventDefault();
    if (submitting || !communityId) return;

    // Turno de hoy ya iniciado: la hora puede haber pasado mientras se editaba (la rejilla ya deshabilita esos turnos; aquí se cubre el caso de haberlos seleccionado antes). Mismo criterio que el alta.
    if (date === todayIso() && start) {
      const now = new Date();
      const nowMinutes = now.getHours() * 60 + now.getMinutes();
      if (timeToMinutes(start) <= nowMinutes) {
        setErrors({
          start_time:
            "Ese turno ya ha pasado: elige uno que aún no haya empezado.",
        });
        setFormError(null);
        setConflict(false);
        return;
      }
    }

    const clientErrors = validateBookingForm({
      booking_date: date,
      start_time: start,
      end_time: end,
    });
    setErrors(clientErrors);
    setFormError(null);
    setConflict(false);
    if (Object.keys(clientErrors).length > 0) return;

    const body = {};
    if (space !== original.space_name) body.space_name = space;
    if (date !== original.booking_date) body.booking_date = date;
    // Las horas viajan siempre en par (restricción del backend).
    if (slotChanged) {
      body.start_time = start;
      body.end_time = end;
    }
    if (notes !== original.notes) body.notes = notes.trim() || null;
    if (Object.keys(body).length === 0) return;

    setSubmitting(true);
    try {
      // Solapamiento previo cuando cambia espacio, fecha u horario; la propia reserva se excluye para que su franja no se auto-ocupe.
      const touchesSlot =
        "space_name" in body || "booking_date" in body || "start_time" in body;
      if (touchesSlot) {
        const { availability } = await getAvailability(communityId, {
          space_name: space,
          booking_date: date,
          exclude_booking_id: booking.id_booking,
        });
        if (overlapsInterval(start, end, availability.occupied)) {
          setFormError("Esa franja ya está ocupada. Elige otra en la tabla.");
          setConflict(true);
          setRefreshToken((value) => value + 1);
          return;
        }
      }
      // Estándar de fechas: la hora del formulario es local y el backend compara en UTC (solo si toca el turno).
      if (touchesSlot) {
        const fechaFinal = body.booking_date ?? date;
        const utc = toUtcSchedule(fechaFinal, body.start_time ?? start);
        const utcFin = toUtcSchedule(fechaFinal, body.end_time ?? end);
        body.booking_date = utc.date;
        body.start_time = utc.time;
        body.end_time = utcFin.time;
      }
      const { booking: updated } = await updateBooking(
        booking.id_booking,
        body
      );
      onSaved(updated);
      showToast({
        message: `Reserva #${updated.id_booking} actualizada`,
        type: "success",
      });
      setErrors({});
    } catch (err) {
      const message = isApiError(err)
        ? err.message
        : "No se pudieron guardar los cambios.";
      const isConflict =
        isApiError(err) && (err.code === "CONFLICT" || err.status === 409);
      setFormError(message);
      setConflict(isConflict);
      if (isConflict) setRefreshToken((value) => value + 1);
    } finally {
      setSubmitting(false);
    }
  }

  /** Restaura los valores originales sin recargar la página. */
  function handleDiscard() {
    setSpace(original.space_name);
    setDate(original.booking_date);
    setStart(original.start_time);
    setEnd(original.end_time);
    setNotes(original.notes);
    setErrors({});
    setFormError(null);
    setConflict(false);
  }

  return (
    <form className={styles.layout} onSubmit={handleSubmit} noValidate>
      <div className={styles["layout-main"]}>
        <div className={styles.card}>
          {formError ? (
            <Alert
              variant="danger"
              title={
                conflict
                  ? "La franja ya está ocupada"
                  : "No se pudieron guardar los cambios"
              }
            >
              {formError}
              {conflict ? (
                <p className={styles["conflict-hint"]}>
                  La tabla se ha actualizado con las reservas vigentes:
                  revisa los turnos y vuelve a intentarlo.
                </p>
              ) : null}
            </Alert>
          ) : null}
          <SpaceSwapSection
            spaces={spaces}
            value={space}
            onChange={setSpace}
          />
          <hr className={styles.divider} />
          <SlotTable
            communityId={communityId}
            space={space}
            date={date}
            onDateChange={(value) => {
              setDate(value);
              setErrors({});
            }}
            excludeBookingId={booking.id_booking}
            currentSlot={currentSlot}
            selected={{ start_time: start, end_time: end }}
            onSelect={(slot) => {
              setStart(slot.start_time);
              setEnd(slot.end_time);
              setErrors({});
            }}
            refreshToken={refreshToken}
            dateError={errors.booking_date ?? null}
          />
          {slotError ? (
            <p className={styles.error} role="alert">
              {slotError}
            </p>
          ) : null}
          <hr className={styles.divider} />
          {/* 3. Notas. */}
          <section className={styles.step} aria-labelledby="edit-notes">
            <StepHead
              step={3}
              id="edit-notes"
              title="Notas"
              subtitle="Descripción / Comentario"
            />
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
      {/* Columna derecha: el span de la rejilla lo aporta el envoltorio. */}
      <div className={styles["layout-side"]}>
        <ChangeSummary
          space={space}
          date={date}
          originalSlot={originalSlot}
          newSlot={newSlot}
          dirty={dirty}
          submitting={submitting}
          onDiscard={handleDiscard}
        />
      </div>
    </form>
  );
}
