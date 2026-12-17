import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { cancelBooking, getBooking } from "../../../api/bookingsApi.js";
import { isApiError } from "../../../api/client.js";
import { getUser } from "../../../api/usersApi.js";
import CalendarIcon from "../../../assets/calendar.svg?react";
import GroupsIcon from "../../../assets/groups.svg?react";
import ShieldIcon from "../../../assets/shield.svg?react";
import AsyncState from "../../../components/states/AsyncState.jsx";
import Badge from "../../../components/ui/Badge.jsx";
import Button from "../../../components/ui/Button.jsx";
import ConfirmDialog from "../../../components/ui/ConfirmDialog.jsx";
import Skeleton from "../../../components/ui/Skeleton.jsx";
import { useApi } from "../../../hooks/useApi.jsx";
import { useAuth } from "../../../hooks/useAuth.jsx";
import { useConfirm } from "../../../hooks/useConfirm.jsx";
import { useDocumentTitle } from "../../../hooks/useDocumentTitle.jsx";
import {
  selectCommunity,
  selectMembership,
  useCommunityStore,
} from "../../../stores/communityStore.js";
import { useUiStore } from "../../../stores/uiStore.js";
import {
  formatDate,
  formatDateTime,
  formatTime,
  getBookingStatusLabel,
  toLocalSchedule,
} from "../../../utils/formatters.js";
import { ROLES } from "../../../utils/permissions.js";
import { timeToMinutes } from "../../../utils/validators.js";
import { hasStarted } from "../../../utils/bookingTime.js";
import styles from "./BookingDetailView.module.css";
import { getSpaceIcon } from "../../../components/ui/spaceIcon.jsx";
import { useSpacesQuery } from "../../../hooks/useSpacesQuery.jsx";

/** Variantes del `Badge` por estado (espejo del listado). */
const STATUS_VARIANTS = Object.freeze({
  IN_PROGRESS: "info",
  COMPLETED: "success",
  CANCELLED: "neutral",
});

/** Etiquetas del estado de la fianza (valores reales del backend). */
const DEPOSIT_LABELS = Object.freeze({
  NOT_REQUIRED: "No requerida",
  PENDING: "Pendiente",
});

/**
 * Genera un archivo `.ics` con la reserva y lo descarga.
 *
 * @param {object} booking - Reserva (`booking_date`, `start_time`, `end_time`, `reference`).
 * @param {string} spaceName - Nombre del espacio.
 * @returns {void} Descarga el `.ics` en el navegador.
 */
function downloadIcs(booking, spaceName) {
  const stamp = (date, time) =>
    `${String(date).replace(/-/g, "")}T${String(time).slice(0, 5).replace(":", "")}00`;
  const now = `${new Date().toISOString().replace(/[-:]/g, "").split(".")[0]}Z`;
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Domu//Reservas//ES",
    "CALSCALE:GREGORIAN",
    "BEGIN:VEVENT",
    `UID:booking-${booking.id_booking}@domu`,
    `DTSTAMP:${now}`,
    `DTSTART:${stamp(booking.booking_date, booking.start_time)}`,
    `DTEND:${stamp(booking.booking_date, booking.end_time)}`,
    `SUMMARY:Reserva · ${spaceName}`,
    `LOCATION:${spaceName}`,
    `DESCRIPTION:Reserva ${booking.reference ?? `#${booking.id_booking}`} en Domu.`,
    "END:VEVENT",
    "END:VCALENDAR",
  ];
  const blob = new Blob([lines.join("\r\n")], {
    type: "text/calendar;charset=utf-8",
  });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = `${booking.reference ?? `reserva-${booking.id_booking}`}.ics`;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

/**
 * Detalle de una reserva (`/bookings/:bookingId`).
 *
 * @returns {JSX.Element} Vista de detalle con un único `h1`.
 */
export default function BookingDetailView() {
  useDocumentTitle("Detalle de reserva");
  const { bookingId } = useParams();
  const navigate = useNavigate();
  const membership = useCommunityStore(selectMembership);
  const community = useCommunityStore(selectCommunity);
  const communityId = membership?.id_community ?? null;
  const communityName = membership?.name ?? community?.name ?? null;
  const { user, role } = useAuth();
  const isPresident = role === ROLES.PRESIDENT;
  const spaces = useSpacesQuery(communityId);
  const { confirm, dialogProps } = useConfirm();
  const showToast = useUiStore((state) => state.showToast);
  const [cancelling, setCancelling] = useState(false);

  const fetchBooking = useCallback((options, id) => getBooking(id, options), []);
  const { data, loading, error, execute } = useApi(fetchBooking, {
    immediate: false,
  });
  useEffect(() => {
    execute(bookingId);
  }, [bookingId, execute]);

  // Estándar de fechas: UTC del backend → hora local.
  const booking = data?.booking
    ? toLocalSchedule(data.booking, { dateKey: "booking_date" })
    : null;
  const isOwn = Boolean(booking && user && booking.id_user === user.id_user);

  // Titular: la sesión cuando es propia; si no, el detalle del usuario (la ruta `GET /users/:userId` es solo para `PRESIDENT`).
  const fetchOwner = useCallback(
    (options, userId) => getUser(userId, options),
    [],
  );
  const owner = useApi(fetchOwner, { immediate: false });
  const { execute: executeOwner, data: ownerData } = owner;
  useEffect(() => {
    if (booking && !isOwn) {
      executeOwner(booking.id_user);
    }
  }, [booking, isOwn, executeOwner]);
  const ownerUser = isOwn ? user : (ownerData?.user ?? null);
  const ownerHousing = isOwn
    ? (membership?.housing ?? null)
    : (ownerUser?.housing ?? null);

  const space = spaces?.find((item) => item.name === booking?.space_name) ?? null;

  const active = booking?.status === "IN_PROGRESS";
  const editable = Boolean(
    active && !hasStarted(booking) && (isOwn || isPresident),
  );
  const cancellable = Boolean(
    active && (isPresident || (isOwn && !hasStarted(booking))),
  );
  const duration =
    booking && booking.start_time && booking.end_time
      ? timeToMinutes(booking.end_time) - timeToMinutes(booking.start_time)
      : null;

  /** Cancela la reserva tras confirmarlo en el diálogo. */
  const handleCancel = async () => {
    if (!booking) return;
    const confirmed = await confirm(
      `¿Cancelar la reserva de ${booking.space_name} del ${formatDate(booking.booking_date)}?`,
      {
        title: "Cancelar reserva",
        confirmLabel: "Sí, cancelar",
        cancelLabel: "No, volver",
      },
    );
    if (!confirmed) return;
    setCancelling(true);
    try {
      await cancelBooking(booking.id_booking);
      showToast({
        message: `Reserva #${booking.id_booking} cancelada`,
        type: "success",
      });
      // El estado cambia en el sitio (la vista sigue montada).
      execute(bookingId);
    } catch (err) {
      showToast({
        message: isApiError(err)
          ? err.message
          : "No se pudo cancelar la reserva.",
        type: "error",
      });
    } finally {
      setCancelling(false);
    }
  };

  const statusVariant = booking
    ? (STATUS_VARIANTS[booking.status] ?? "neutral")
    : "neutral";

  return (
    <section className={styles.view} aria-labelledby="booking-detail-title">
      <Link className={styles.back} to="/bookings">
        ← Volver a Reservas
      </Link>

      <header className={styles.header}>
        <div className={styles["header-text"]}>
          <p className={styles.eyebrow}>
            <span className={styles.dot} aria-hidden="true" />
            Instalaciones comunitarias
            {communityName ? ` • ${communityName}` : ""}
            <span className={styles.separator} aria-hidden="true">
              /
            </span>
            <span className={styles.scope}>Detalles de reserva</span>
          </p>
          <div className={styles.titleRow}>
            <h1 id="booking-detail-title" className={styles.title}>
              Detalles de Reserva
            </h1>
            {booking ? (
              <Badge variant={statusVariant} dot>
                {getBookingStatusLabel(booking.status)}
              </Badge>
            ) : null}
            {booking?.reference ? (
              <span className={styles.ref}>{booking.reference}</span>
            ) : null}
          </div>
        </div>
        {booking ? (
          <div className={styles.actions}>
            {editable ? (
              <Button
                variant="secondary"
                onClick={() =>
                  navigate(`/bookings/${booking.id_booking}/edit`)
                }
              >
                Editar Reserva
              </Button>
            ) : null}
            {cancellable ? (
              <Button
                variant="ghost"
                className={styles["btn-cancel"]}
                disabled={cancelling}
                onClick={handleCancel}
              >
                {cancelling ? "Cancelando…" : "Cancelar Reserva"}
              </Button>
            ) : null}
          </div>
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
          const SpaceIcon = getSpaceIcon(current.space_name);
          const statusVariantCurrent =
            STATUS_VARIANTS[current.status] ?? "neutral";
          const deposit =
            space && Number(space.deposit) > 0
              ? `${Number(space.deposit).toLocaleString("es-ES", {
                  minimumFractionDigits: 2,
                  maximumFractionDigits: 2,
                })} € · fianza ${DEPOSIT_LABELS[current.deposit_status] ?? current.deposit_status ?? "—"}`
              : null;
          return (
            <div className={styles.grid}>
              {/* ---------- Columna principal (8 de12) ---------- */}
              <div className={styles.main}>
                {/* Tarjeta1: espacio */}
                <section className={styles.card}>
                  <div className={styles["card-head"]}>
                    <span className={styles["card-icon"]} aria-hidden="true">
                      <SpaceIcon width={22} height={22} />
                    </span>
                    <div className={styles["card-heading"]}>
                      <h2 className={styles["card-title"]}>
                        Espacio de la Reserva
                      </h2>
                      <p className={styles["card-sub"]}>
                        Instalación comunitaria asignada
                      </p>
                    </div>
                    <span className={styles["card-pill"]}>
                      {space?.slot_minutes
                        ? `TURNOS DE ${space.slot_minutes} MIN`
                        : "ESPACIO COMÚN"}
                    </span>
                  </div>
                  <div className={styles.cells3}>
                    <div className={styles.cell}>
                      <p className={styles["cell-label"]}>Instalación</p>
                      <p className={styles["cell-value"]}>{current.space_name}</p>
                    </div>
                    <div className={styles.cell}>
                      <p className={styles["cell-label"]}>Características</p>
                      <p className={styles["cell-value"]}>
                        {space?.equipment || "Sin datos"}
                      </p>
                    </div>
                    <div className={styles.cell}>
                      <p className={styles["cell-label"]}>Capacidad</p>
                      <p className={styles["cell-value"]}>
                        {space?.capacity ? `${space.capacity} plazas` : "Sin datos"}
                      </p>
                    </div>
                  </div>
                </section>

                {/* Tarjeta2: titular */}
                <section className={styles.card}>
                  <div className={styles["card-head"]}>
                    <span className={styles["card-icon"]} aria-hidden="true">
                      <GroupsIcon width={22} height={22} />
                    </span>
                    <div className={styles["card-heading"]}>
                      <h2 className={styles["card-title"]}>Datos del Usuario</h2>
                      <p className={styles["card-sub"]}>
                        Residente titular de la reserva
                      </p>
                    </div>
                    <span className={`${styles["card-pill"]} ${styles["card-pill--blue"]}`}>
                      {isOwn ? "Tu reserva" : "Vecino"}
                    </span>
                  </div>
                  <div className={styles.cells2}>
                    <div className={styles.row}>
                      <span className={styles["row-label"]}>Nombre</span>
                      <span className={styles["row-value"]}>
                        {ownerUser
                          ? `${ownerUser.name} ${ownerUser.surname}`
                          : "—"}
                      </span>
                    </div>
                    <div className={styles.row}>
                      <span className={styles["row-label"]}>Vivienda</span>
                      <span className={styles["row-value"]}>
                        {ownerHousing || "—"}
                      </span>
                    </div>
                    <div className={styles.row}>
                      <span className={styles["row-label"]}>Email</span>
                      <span className={`${styles["row-value"]} ${styles.mono}`}>
                        {ownerUser?.email || "—"}
                      </span>
                    </div>
                    <div className={styles.row}>
                      <span className={styles["row-label"]}>Teléfono</span>
                      <span className={`${styles["row-value"]} ${styles.mono}`}>
                        {ownerUser?.phone || "—"}
                      </span>
                    </div>
                  </div>
                </section>

                {/* Tarjeta3: datos de la reserva */}
                <section className={styles.card}>
                  <div className={styles["card-head"]}>
                    <span className={styles["card-icon"]} aria-hidden="true">
                      <CalendarIcon width={22} height={22} />
                    </span>
                    <div className={styles["card-heading"]}>
                      <h2 className={styles["card-title"]}>
                        Datos de la Reserva
                      </h2>
                      <p className={styles["card-sub"]}>
                        Registro temporal, turno y condiciones
                      </p>
                    </div>
                  </div>
                  <div className={styles.list}>
                    <div className={styles.line}>
                      <span className={styles["line-label"]}>
                        Fecha de creación de la reserva
                      </span>
                      <span className={`${styles["line-value"]} ${styles.mono}`}>
                        {formatDateTime(current.created_at) ?? "—"}
                      </span>
                    </div>
                    <div className={styles.line}>
                      <span className={styles["line-label"]}>
                        Día y turno elegido
                      </span>
                      <span className={`${styles["line-value"]} ${styles.mono} ${styles.highlight}`}>
                        {formatDate(current.booking_date)} ·{" "}
                        {formatTime(current.start_time)} a{" "}
                        {formatTime(current.end_time)}
                        {duration !== null ? ` (${duration} min)` : ""}
                      </span>
                    </div>
                    <div className={styles.line}>
                      <span className={styles["line-label"]}>
                        Estado de la reserva
                      </span>
                      <Badge variant={statusVariantCurrent} dot>
                        {getBookingStatusLabel(current.status)}
                      </Badge>
                    </div>
                    <div className={styles.line}>
                      <span className={styles["line-label"]}>Tarifa / Fianza</span>
                      <span className={styles["line-value"]}>
                        {deposit ?? "Incluida en cuota residente · 0,00 €"}
                      </span>
                    </div>
                    <div className={styles.line}>
                      <span className={styles["line-label"]}>
                        Notas del usuario
                      </span>
                      <span className={styles["line-value"]}>
                        {current.notes || "Sin notas añadidas."}
                      </span>
                    </div>
                  </div>
                </section>
              </div>

              {/* ---------- Columna lateral (4 de12, sticky) ---------- */}
              <aside className={styles.side}>
                {/* Resumen rápido + descarga de calendario */}
                <section className={styles.card}>
                  <h2 className={styles["card-title"]}>Resumen Rápido</h2>
                  <div className={styles.summary}>
                    <div className={styles["summary-row"]}>
                      <span className={styles["row-label"]}>Código</span>
                      <span className={`${styles["row-value"]} ${styles.mono}`}>
                        {current.reference ?? `#${current.id_booking}`}
                      </span>
                    </div>
                    <div className={styles["summary-row"]}>
                      <span className={styles["row-label"]}>Instalación</span>
                      <span className={styles["row-value"]}>
                        {current.space_name}
                      </span>
                    </div>
                    <div className={styles["summary-row"]}>
                      <span className={styles["row-label"]}>Fecha</span>
                      <span className={`${styles["row-value"]} ${styles.mono}`}>
                        {formatDate(current.booking_date)}
                      </span>
                    </div>
                    <div className={styles["summary-row"]}>
                      <span className={styles["row-label"]}>Horario</span>
                      <span className={`${styles["row-value"]} ${styles.mono}`}>
                        {formatTime(current.start_time)} -{" "}
                        {formatTime(current.end_time)}
                      </span>
                    </div>
                  </div>
                  <div className={styles["summary-action"]}>
                    <Button
                      variant="primary"
                      fullWidth
                      onClick={() =>
                        downloadIcs(current, current.space_name)
                      }
                    >
                      <CalendarIcon width={16} height={16} />
                      Añadir a Calendario
                    </Button>
                  </div>
                </section>

                {/* Normativa aplicable (reglas reales del servidor) */}
                <section className={styles.card}>
                  <div className={styles["card-head"]}>
                    <span className={styles["card-icon"]} aria-hidden="true">
                      <ShieldIcon width={22} height={22} />
                    </span>
                    <div className={styles["card-heading"]}>
                      <h2 className={styles["card-title"]}>
                        Normativa Aplicable
                      </h2>
                    </div>
                  </div>
                  <p className={styles["rules-meta"]}>REGLAS DE USO</p>
                  <ul className={styles.rules}>
                    <li className={styles.rule}>
                      <span className={styles["rule-dot"]} aria-hidden="true" />
                      <span>
                        Duración entre <strong>30 minutos y4 horas</strong> por
                        turno.
                      </span>
                    </li>
                    <li className={styles.rule}>
                      <span className={styles["rule-dot"]} aria-hidden="true" />
                      <span>
                        Antelación de hasta <strong>30 días</strong>, sin fechas
                        pasadas ni turnos de hoy ya iniciados.
                      </span>
                    </li>
                    <li className={styles.rule}>
                      <span className={styles["rule-dot"]} aria-hidden="true" />
                      <span>
                        El autor cancela <strong>antes de que empiece</strong>;
                        el presidente, cuando quiera.
                      </span>
                    </li>
                    <li className={styles.rule}>
                      <span className={styles["rule-dot"]} aria-hidden="true" />
                      <span>
                        El sistema marca la reserva como{" "}
                        <strong>completada</strong> al terminar el turno.
                      </span>
                    </li>
                  </ul>
                </section>
              </aside>
            </div>
          );
        }}
      </AsyncState>

      {/* Confirmación de la cancelación */}
      <ConfirmDialog {...dialogProps} />
    </section>
  );
}
