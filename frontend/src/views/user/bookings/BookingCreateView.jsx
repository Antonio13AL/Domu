import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { createBooking, getAvailability } from "../../../api/bookingsApi.js";
import { isApiError } from "../../../api/client.js";
import Alert from "../../../components/ui/Alert.jsx";
import Button from "../../../components/ui/Button.jsx";
import EmptyState from "../../../components/ui/EmptyState.jsx";
import FormField from "../../../components/ui/FormField.jsx";
import Input from "../../../components/ui/Input.jsx";
import Select from "../../../components/ui/Select.jsx";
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
  validateBookingForm,
} from "../../../utils/validators.js";
import AvailabilityGrid from "./AvailabilityGrid.jsx";
import styles from "./BookingCreateView.module.css";
import { useSpacesQuery } from "./useSpacesQuery.jsx";

/**
 * Formulario de alta de reserva (`/bookings/new`).
 *
 * Comparte espacio y fecha con la rejilla de disponibilidad (estado
 * controlado), carga el catálogo real de espacios con `GET /spaces/:id`
 * (sin listas hardcodeadas) y valida en cliente las reglas del
 * servidor: fechas pasadas, antelación máxima, duración entre 30
 * minutos y 4 horas y solapamiento con las franjas ocupadas que
 * devuelve el backend.
 *
 * @returns {JSX.Element} Formulario de creación con un único `h1`.
 */
export default function BookingCreateView() {
  useDocumentTitle("Reservar espacio");
  const navigate = useNavigate();
  const membership = useCommunityStore(selectMembership);
  const showToast = useUiStore((state) => state.showToast);
  const communityId = membership?.id_community ?? null;

  const [space, setSpace] = useState("");
  /** Catálogo real de espacios (`null` mientras carga). */
  const spaces = useSpacesQuery(communityId);
  // Espacio activo: la elección del usuario si sigue en el catálogo o,
  // al cargar, el primero de la comunidad.
  const activeSpace = spaces?.some((item) => item.name === space)
    ? space
    : (spaces?.[0]?.name ?? "");
  const [date, setDate] = useState(todayIso);
  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");
  const [notes, setNotes] = useState("");
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  /** El último fallo fue un solapamiento (`409`) del servidor. */
  const [conflict, setConflict] = useState(false);

  /** Contador que fuerza el refresco de la rejilla tras un solapamiento. */
  const [refreshToken, setRefreshToken] = useState(0);

  /** Turno elegido en la rejilla (para resaltarlo). */
  const selectedSlot =
    start && end
      ? { space_name: activeSpace, booking_date: date, start_time: start, end_time: end }
      : null;
  /** Opciones del selector: derivadas del catálogo real. */
  const spaceOptions = (spaces ?? []).map((item) => ({
    value: item.name,
    label: item.name,
  }));

  async function handleSubmit(event) {
    event.preventDefault();
    if (submitting || !communityId) return;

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
      // vigente antes de enviar (el backend también lo bloquea con 409).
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
      showToast({ message: `Reserva #${booking.id_booking} creada`, type: "success" });
      navigate("/bookings");
    } catch (error) {
      // El mensaje llega en español desde el contrato de la API.
      const message = isApiError(error)
        ? error.message
        : "No se pudo crear la reserva.";
      // Un 409 con `CONFLICT` significa que la franja se ocupó entre la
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
        <h1 className={styles.title}>Reservar espacio común</h1>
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
        <h1 className={styles.title}>Reservar espacio común</h1>
        <EmptyState title="Sin espacios disponibles">
          Tu comunidad todavía no tiene espacios comunes en el catálogo.
          Pide al presidente que los dé de alta.
        </EmptyState>
      </section>
    );
  }

  return (
    <section className={styles.view} aria-labelledby="booking-create-title">
      <header className={styles.header}>
        <p className={styles.eyebrow}>Nueva reserva</p>
        <h1 id="booking-create-title" className={styles.title}>
          Reservar espacio común
        </h1>
        <p className={styles.lead}>
          Elige el espacio y el turno disponible en la rejilla y completa los
          datos. La reserva nace pendiente de aprobación.
        </p>
      </header>

      {/* Rejilla controlada: comparte espacio y fecha con el formulario. */}
      <AvailabilityGrid
        communityId={communityId}
        spaces={spaces}
        space={activeSpace}
        date={date}
        onSpaceChange={setSpace}
        onDateChange={setDate}
        refreshToken={refreshToken}
        selected={selectedSlot}
        onSelect={(slot) => {
          setStart(slot.start_time);
          setEnd(slot.end_time);
        }}
      />

      <form className={styles.form} onSubmit={handleSubmit} noValidate>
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
                La rejilla se ha actualizado con las reservas vigentes: revisa
                los turnos libres y elige otro.
              </p>
            ) : null}
          </Alert>
        ) : null}

        <div className={styles.row}>
          <FormField label="Espacio" required error={errors.space_name}>
            {(field) => (
              <Select
                {...field}
                options={spaceOptions}
                value={activeSpace}
                disabled={spaces === null || spaceOptions.length === 0}
                onChange={(event) => setSpace(event.target.value)}
              />
            )}
          </FormField>

          <FormField
            label="Fecha"
            required
            error={errors.booking_date}
            hint="De hoy a 30 días por delante."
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

          <FormField label="Inicio" required error={errors.start_time}>
            {(field) => (
              <Input
                {...field}
                type="time"
                value={start}
                step={300}
                onChange={(event) => setStart(event.target.value)}
              />
            )}
          </FormField>

          <FormField
            label="Fin"
            required
            error={errors.end_time}
            hint="Entre 30 minutos y 4 horas."
          >
            {(field) => (
              <Input
                {...field}
                type="time"
                value={end}
                step={300}
                onChange={(event) => setEnd(event.target.value)}
              />
            )}
          </FormField>
        </div>

        <FormField label="Notas" hint="Opcional: indicaciones para la limpieza o el acceso.">
          {(field) => (
            <Textarea
              {...field}
              rows={3}
              value={notes}
              maxLength={65535}
              onChange={(event) => setNotes(event.target.value)}
            />
          )}
        </FormField>

        <div className={styles.actions}>
          <Button type="submit" disabled={submitting}>
            {submitting ? "Creando reserva…" : "Crear reserva"}
          </Button>
          <Button type="button" variant="ghost" onClick={() => navigate("/bookings")}>
            Cancelar
          </Button>
        </div>
      </form>
    </section>
  );
}
