import { useCallback, useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { getBooking } from "../../../api/bookingsApi.js";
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
import {
  formatDateTime,
  getBookingStatusLabel,
} from "../../../utils/formatters.js";
import { ROLES } from "../../../utils/permissions.js";
import BookingEditForm from "./BookingEditForm.jsx";
import styles from "./BookingEditView.module.css";
import { useSpacesQuery } from "./useSpacesQuery.jsx";

/** Variante de `Badge` por estado (espejo del listado). */
const STATUS_VARIANTS = Object.freeze({
  PENDING: "warning",
  CONFIRMED: "success",
  CANCELLED: "neutral",
  REJECTED: "danger",
});

/**
 * Formulario de edición de una reserva (`/bookings/:bookingId/edit`).
 *
 * Réplica de `examples/reservaeditar.html` sobre datos reales: cabecera
 * con antetítulo, píldora de estado y última actualización; debajo, el
 * formulario de tres bloques (`BookingEditForm`) y la columna de
 * comparativa.
 *
 * El backend solo admite `PATCH /bookings/:id` mientras la reserva está
 * `PENDING` y es de la sesión o la gestiona el `PRESIDENT`; en cualquier
 * otro caso se muestra el aviso correspondiente sin formulario.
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
   * Reserva más reciente: la última respuesta del `PATCH` (indexada por
   * id para ignorarla si cambia la ruta) o la servida por el detalle.
   */
  const [saved, setSaved] = useState(null);
  const booking =
    saved && String(saved.id) === String(bookingId)
      ? saved.booking
      : (data?.booking ?? null);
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
        {(current) => {
          const allowed = Boolean(
            current.status === "PENDING" && (isOwn || isPresident)
          );
          // Fuera de la ventana de edición: solo aviso, sin formulario.
          if (!allowed) {
            return (
              <Alert variant="warning" title="Edición no disponible">
                {current.status !== "PENDING"
                  ? `Esta reserva está ${getBookingStatusLabel(
                      current.status
                    ).toLowerCase()}: solo se pueden editar reservas pendientes.`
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
