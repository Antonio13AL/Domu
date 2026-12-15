import { useState } from "react";
import {
  getAvailability,
  updateBooking,
} from "../../../api/bookingsApi.js";
import { isApiError } from "../../../api/client.js";
import Alert from "../../../components/ui/Alert.jsx";
import FormField from "../../../components/ui/FormField.jsx";
import Textarea from "../../../components/ui/Textarea.jsx";
import { useUiStore } from "../../../stores/uiStore.js";
import {
  overlapsInterval,
  validateBookingForm,
} from "../../../utils/validators.js";
import ChangeSummary from "./ChangeSummary.jsx";
import SlotTable from "./SlotTable.jsx";
import SpaceSwapSection from "./SpaceSwapSection.jsx";
import StepHead from "./StepHead.jsx";
import styles from "./BookingEditView.module.css";

/**
 * Formulario de edición de una reserva.
 *
 * Vive dentro de `BookingEditView` y se monta con `key` por reserva, de
 * modo que el estado (espacio, fecha, turno, notas) se inicializa con los
 * valores servidos en el montaje y no necesita efectos de sincronización.
 *
 * Envía **solo los campos modificados** (`PATCH /bookings/:id` exige al
 * menos uno), valida la fecha en cliente, comprueba el solapamiento
 * previo excluyendo la propia reserva y refresca la tabla de turnos si el
 * servidor responde `409`.
 *
 * @param {Object} props
 * @param {object} props.booking - Reserva cargada (fuente de la copia original).
 * @param {object[]|null} props.spaces - Catálogo de espacios de la comunidad.
 * @param {number|string|null} props.communityId - Comunidad activa.
 * @param {(booking: object) => void} props.onSaved - Entrega la reserva actualizada al contenedor.
 * @returns {JSX.Element} Formulario con bloques 1–3 y columna de comparativa.
 */
export default function BookingEditForm({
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
      // Solapamiento previo cuando cambia espacio, fecha u horario; la
      // propia reserva se excluye para que su franja no se auto-ocupe.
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
