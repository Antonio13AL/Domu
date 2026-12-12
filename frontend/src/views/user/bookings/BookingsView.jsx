import { useCallback, useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { cancelBooking, changeBookingStatus, getBookings } from "../../../api/bookingsApi.js";
import { isApiError } from "../../../api/client.js";
import AsyncState from "../../../components/states/AsyncState.jsx";
import Badge from "../../../components/ui/Badge.jsx";
import Button from "../../../components/ui/Button.jsx";
import ConfirmDialog from "../../../components/ui/ConfirmDialog.jsx";
import DataTable from "../../../components/ui/DataTable.jsx";
import EmptyState from "../../../components/ui/EmptyState.jsx";
import Input from "../../../components/ui/Input.jsx";
import Pagination from "../../../components/ui/Pagination.jsx";
import Select from "../../../components/ui/Select.jsx";
import { useApi } from "../../../hooks/useApi.jsx";
import { useAuth } from "../../../hooks/useAuth.jsx";
import { useConfirm } from "../../../hooks/useConfirm.jsx";
import { useDocumentTitle } from "../../../hooks/useDocumentTitle.jsx";
import {
  selectMembership,
  useCommunityStore,
} from "../../../stores/communityStore.js";
import { useUiStore } from "../../../stores/uiStore.js";
import { formatDate, formatTime, getBookingStatusLabel } from "../../../utils/formatters.js";
import { ROLES } from "../../../utils/permissions.js";
import AvailabilityGrid from "./AvailabilityGrid.jsx";
import styles from "./BookingsView.module.css";

/** Estado inicial de la paginación mientras la URL no lo indique. */
const DEFAULT_LIMIT = 20;

/**
 * Construye los query params de la consulta (función pura, fuera del
 * componente para que la memoización del llamante no dependa de ella).
 *
 * @param {Object} params
 * @param {number} params.page - Página solicitada.
 * @param {number} params.limit - Tamaño de página.
 * @param {string} [params.status] - Filtro de estado.
 * @param {string} [params.space] - Filtro por nombre de espacio.
 * @param {number|null} [params.userId] - `id_user` cuando solo se ven reservas propias.
 * @returns {Record<string, unknown>} Query params de la petición.
 */
function buildQueryParams({ page, limit, status, space, userId }) {
  const query = { page, limit };
  if (status) query.status = status;
  if (space) query.space_name = space;
  if (userId != null) query.id_user = userId;
  return query;
}

/** Variantes del `Badge` por estado de reserva (ámbar, verde, gris, rojo). */
const STATUS_VARIANTS = Object.freeze({
  PENDING: "warning",
  CONFIRMED: "success",
  CANCELLED: "neutral",
  REJECTED: "danger",
});

/** Estados del enum del backend, en el orden en que se muestran. */
const STATUS_VALUES = ["PENDING", "CONFIRMED", "CANCELLED", "REJECTED"];

/** Opciones del filtro de estado, con "Todos" como primera. */
const STATUS_OPTIONS = [
  { value: "", label: "Todos los estados" },
  ...STATUS_VALUES.map((value) => ({
    value,
    label: getBookingStatusLabel(value),
  })),
];

/** Leyenda de estados que acompaña al listado (siempre visible). */
const LEGEND = STATUS_VALUES.map((value) => ({
  value,
  label: getBookingStatusLabel(value),
}));

/**
 * Acciones disponibles en una fila según quién mira y su estado.
 *
 * Vecino: solo cancelar **su propia** reserva mientras `PENDING` (límite
 * del backend). Presidente: `PENDING → CONFIRMED | REJECTED | CANCELLED`
 * y `CONFIRMED → CANCELLED` (máquina de estados documentada en
 * `changeBookingStatus`); `CANCELLED` y `REJECTED` son finales.
 *
 * @param {{id_user: number, status: string}} row - Fila de la reserva.
 * @param {Object} context
 * @param {number|null} context.currentUserId - Identificador de la sesión.
 * @param {boolean} context.isPresident - ¿La sesión es de presidente?
 * @returns {{key: "CONFIRMED"|"REJECTED"|"CANCELLED", label: string}[]} Acciones de la fila.
 */
function getRowActions(row, { currentUserId, isPresident }) {
  if (isPresident) {
    const actions = [];
    if (row.status === "PENDING") {
      actions.push({ key: "CONFIRMED", label: "Aprobar" });
      actions.push({ key: "REJECTED", label: "Rechazar" });
    }
    if (row.status === "PENDING" || row.status === "CONFIRMED") {
      actions.push({ key: "CANCELLED", label: "Cancelar" });
    }
    return actions;
  }

  const isOwnPending = row.id_user === currentUserId && row.status === "PENDING";
  return isOwnPending ? [{ key: "CANCELLED", label: "Cancelar" }] : [];
}

/** Texto del botón mientras la petición está en vuelo. */
const BUSY_LABELS = Object.freeze({
  CONFIRMED: "Aprobando…",
  REJECTED: "Rechazando…",
  CANCELLED: "Cancelando…",
});

/** Clase de CSS por acción (nombres en minúsculas, convención kebab-case). */
const ACTION_STYLE = Object.freeze({
  CONFIRMED: "action--approve",
  REJECTED: "action--reject",
  CANCELLED: "action--cancel",
});

/** Copia del diálogo y del toast por acción. */
const RESOLVE_COPY = Object.freeze({
  CONFIRMED: {
    verb: "Aprobar",
    title: "Aprobar reserva",
    confirmLabel: "Sí, aprobar",
    past: "aprobada",
    failure: "actualizar la reserva",
  },
  REJECTED: {
    verb: "Rechazar",
    title: "Rechazar reserva",
    confirmLabel: "Sí, rechazar",
    past: "rechazada",
    failure: "actualizar la reserva",
  },
  CANCELLED: {
    verb: "Cancelar",
    title: "Cancelar reserva",
    confirmLabel: "Sí, cancelar",
    past: "cancelada",
    failure: "cancelar la reserva",
  },
});

/**
 * Define las columnas del listado, incluida la de acciones.
 *
 * @param {Object} context
 * @param {number|null} context.currentUserId - Identificador de la sesión.
 * @param {boolean} context.isPresident - ¿La sesión es de presidente?
 * @param {string|null} context.busyKey - Fila/acción en curso (`id:estado`).
 * @param {(booking: object, nextStatus: string) => void} context.onAction - Abre el diálogo.
 * @returns {object[]} Definición de columnas (compartida por tabla y tarjetas).
 */
function buildColumns({ currentUserId, isPresident, busyKey, onAction }) {
  return [
    { key: "space_name", header: "Espacio" },
    {
      key: "booking_date",
      header: "Fecha",
      render: (row) => formatDate(row.booking_date),
    },
    {
      key: "horario",
      header: "Horario",
      render: (row) => (
        <span className={styles.time}>
          {formatTime(row.start_time)} — {formatTime(row.end_time)}
        </span>
      ),
    },
    {
      key: "status",
      header: "Estado",
      render: (row) => (
        <Badge variant={STATUS_VARIANTS[row.status] ?? "neutral"}>
          {getBookingStatusLabel(row.status)}
        </Badge>
      ),
    },
    {
      key: "notes",
      header: "Notas",
      render: (row) => row.notes || "—",
    },
    {
      key: "actions",
      header: "Acciones",
      align: "end",
      actions: true,
      render: (row) => {
        const actions = getRowActions(row, { currentUserId, isPresident });
        if (actions.length === 0) {
          return (
            <span className={styles.noAction} aria-label="Sin acciones">
              —
            </span>
          );
        }

        return (
          <span className={styles.actions}>
            {actions.map((action) => {
              const key = `${row.id_booking}:${action.key}`;
              const busy = busyKey === key;
              return (
                <Button
                  key={action.key}
                  variant="ghost"
                  className={styles[ACTION_STYLE[action.key]]}
                  disabled={busy}
                  onClick={() => onAction(row, action.key)}
                >
                  {busy ? BUSY_LABELS[action.key] : action.label}
                </Button>
              );
            })}
          </span>
        );
      },
    },
  ];
}

/**
 * Listado de reservas de los espacios comunes (`/bookings`).
 *
 * Listado role-aware: el vecino ve solo sus reservas (el filtro
 * `id_user` lo aplica el backend) y el presidente ve todas las de la
 * comunidad. Filtros, paginación y estado viven en la URL; la consulta
 * se deriva con `useApi` (cancelación incluida) y los estados de
 * carga/vacío/error los aporta `AsyncState`.
 *
 * @returns {JSX.Element} Sección del listado con un único `h1`.
 */
export default function BookingsView() {
  useDocumentTitle("Reservas");
  const membership = useCommunityStore(selectMembership);
  const communityId = membership?.id_community ?? null;
  const { user, role } = useAuth();
  const isPresident = role === ROLES.PRESIDENT;

  /** Turno elegido en la rejilla de disponibilidad (el alta llega después). */
  const [selectedSlot, setSelectedSlot] = useState(null);

  /** Fila/acción en curso (`id:estado`), para el texto del botón. */
  const [busyKey, setBusyKey] = useState(null);

  /** Diálogo de confirmación y aviso de resultado. */
  const { confirm, dialogProps } = useConfirm();
  const showToast = useUiStore((state) => state.showToast);

  const [searchParams, setSearchParams] = useSearchParams();
  const page = Math.max(1, Number(searchParams.get("page")) || 1);
  const limit = Math.max(1, Number(searchParams.get("limit")) || DEFAULT_LIMIT);
  const status = searchParams.get("status") ?? "";
  const space = (searchParams.get("space") ?? "").trim();

  // Alcance por rol: el vecino solo ve sus reservas (el backend filtra
  // por `id_user`) y el presidente, todas las de la comunidad.
  const userId = isPresident || user?.id_user == null ? null : user.id_user;

  const fetchBookings = useCallback(
    (options, requestedPage, requestedLimit) =>
      getBookings(
        communityId,
        buildQueryParams({
          page: requestedPage,
          limit: requestedLimit,
          status,
          space,
          userId,
        }),
        options,
      ),
    [communityId, status, space, userId],
  );
  const { data, loading, error, execute } = useApi(fetchBookings, {
    immediate: false,
  });

  // Reservas propias de la página cargada: la rejilla de disponibilidad
  // las marca como "Tu reserva" en lugar de "No disponible".
  const ownBookingIds = (data?.bookings ?? [])
    .filter((booking) => booking.id_user === user?.id_user)
    .map((booking) => booking.id_booking);

  // La URL manda: cada cambio de página, límite o filtro reconsulta con
  // cancelación de la petición anterior (useApi). `status` y `space` van
  // en las dependencias porque `execute` tiene identidad estable.
  useEffect(() => {
    if (!communityId) return;
    execute(page, limit);
  }, [communityId, page, limit, status, space, execute]);

  /** Escribe en la URL conservando el resto de parámetros. */
  const updateParams = (patch) => {
    const next = new URLSearchParams(searchParams);
    Object.entries(patch).forEach(([key, value]) => {
      if (value === null || value === undefined || value === "") {
        next.delete(key);
      } else {
        next.set(key, String(value));
      }
    });
    setSearchParams(next);
  };

  const retry = () => execute(page, limit);
  const goToPage = (nextPage) => updateParams({ page: nextPage });
  const changeLimit = (nextLimit) => updateParams({ limit: nextLimit, page: 1 });
  const onStatusChange = (value) => updateParams({ status: value, page: 1 });
  const onSpaceChange = (value) => updateParams({ space: value, page: 1 });
  const clearFilters = () => updateParams({ status: null, space: null, page: 1 });

  /**
   * Reserva una acción sobre una fila (aprobar, rechazar o cancelar)
   * tras confirmarla en el diálogo.
   *
   * El `ConfirmDialog` se cierra al aceptar (por diseño del hook), así que
   * el progreso se muestra en el botón de la fila y los fallos llegan como
   * toast de error, sin bloquear el resto del listado.
   *
   * @param {{id_booking: number, space_name: string, booking_date: string}} booking - Reserva.
   * @param {"CONFIRMED"|"REJECTED"|"CANCELLED"} nextStatus - Estado destino.
   */
  const handleAction = async (booking, nextStatus) => {
    const copy = RESOLVE_COPY[nextStatus];
    const confirmed = await confirm(
      `¿${copy.verb} la reserva de ${booking.space_name} del ${formatDate(booking.booking_date)}?`,
      {
        title: copy.title,
        confirmLabel: copy.confirmLabel,
        cancelLabel: "No, volver",
      }
    );
    if (!confirmed) return;

    setBusyKey(`${booking.id_booking}:${nextStatus}`);
    try {
      // Cancelar reutiliza el DELETE (vecino o presidente); aprobar y
      // rechazar pasan por el endpoint de estado del presidente.
      if (nextStatus === "CANCELLED") {
        await cancelBooking(booking.id_booking);
      } else {
        await changeBookingStatus(booking.id_booking, nextStatus);
      }
      showToast({
        message: `Reserva #${booking.id_booking} ${copy.past}`,
        type: "success",
      });
      // Refresca la página actual: el estado de la fila cambia.
      execute(page, limit);
    } catch (error) {
      showToast({
        message: isApiError(error)
          ? error.message
          : `No se pudo ${copy.failure}.`,
        type: "error",
      });
    } finally {
      setBusyKey(null);
    }
  };

  const active = Boolean(status || space);

  /** Columnas con las acciones según sesión, estado y progreso. */
  const columns = buildColumns({
    currentUserId: user?.id_user ?? null,
    isPresident,
    busyKey,
    onAction: handleAction,
  });

  const header = (
    <header className={styles.header}>
      <div className={styles["header-text"]}>
        <p className={styles.eyebrow}>
          <span className={styles.dot} aria-hidden="true" />
          Instalaciones comunitarias
          <span className={styles.separator} aria-hidden="true">
            /
          </span>
          <span className={styles.scope}>
            {isPresident ? "Reservas de la comunidad" : "Tus reservas"}
          </span>
        </p>
        <h1 id="bookings-title" className={styles.title}>
          Reservas de instalaciones comunes
        </h1>
        <p className={styles.lead}>
          Consulta los turnos reservados en los espacios comunes y su estado
          de aprobación.
        </p>
      </div>
      <Link className={styles.action} to="/bookings/new">
        Nueva reserva
      </Link>
    </header>
  );

  if (!communityId) {
    return (
      <section className={styles.view} aria-labelledby="bookings-title">
        {header}
        <EmptyState title="Sin comunidad asignada">
          Tu cuenta no tiene una comunidad activa. Pide una invitación al
          presidente para ver las reservas.
        </EmptyState>
      </section>
    );
  }

  return (
    <section className={styles.view} aria-labelledby="bookings-title">
      {header}

      {/* Leyenda de estados: refuerza lo que comunican los Badges. */}
      <ul className={styles.legend} aria-label="Significado de los estados">
        {LEGEND.map((item) => (
          <li key={item.value} className={styles["legend-item"]}>
            <span
              className={`${styles["legend-dot"]} ${styles[`legend-dot--${item.value}`]}`}
              aria-hidden="true"
            />
            {item.label}
          </li>
        ))}
      </ul>

      {/* Disponibilidad: espacio + día + turnos libres, previa al alta. */}
      <AvailabilityGrid
        communityId={communityId}
        ownBookingIds={ownBookingIds}
        selected={selectedSlot}
        onSelect={setSelectedSlot}
      />

      {selectedSlot ? (
        <p className={styles.selection} role="status">
          Turno elegido:{" "}
          <strong>
            {selectedSlot.start_time} — {selectedSlot.end_time}
          </strong>{" "}
          · {selectedSlot.space_name} · {formatDate(selectedSlot.booking_date)}
        </p>
      ) : null}

      {/* Filtros de espacio y estado (asociación explícita label/control). */}
      <div
        className={styles.filters}
        role="group"
        aria-label="Filtros de reservas"
      >
        <label className={styles.field} htmlFor="bookings-space">
          <span className={styles["field-label"]}>Espacio</span>
          <Input
            id="bookings-space"
            type="search"
            value={space}
            placeholder="Nombre del espacio"
            onChange={(event) => onSpaceChange(event.target.value)}
          />
        </label>
        <label className={styles.field} htmlFor="bookings-status">
          <span className={styles["field-label"]}>Estado</span>
          <Select
            id="bookings-status"
            options={STATUS_OPTIONS}
            value={status}
            onChange={(event) => onStatusChange(event.target.value)}
          />
        </label>
        {active ? (
          <div className={styles.clear}>
            <button
              type="button"
              className={styles["clear-button"]}
              onClick={clearFilters}
            >
              Limpiar filtros
            </button>
          </div>
        ) : null}
      </div>

      <AsyncState
        loading={loading}
        error={error}
        data={data}
        onRetry={retry}
        isEmpty={(payload) => !payload?.bookings?.length}
        empty={
          <EmptyState title={active ? "Sin resultados" : "Sin reservas"}>
            {active
              ? "Ninguna reserva coincide con los filtros aplicados."
              : "Cuando reserves un espacio, la reserva aparecerá aquí."}
          </EmptyState>
        }
      >
        {(payload) => (
          <>
            <DataTable
              columns={columns}
              rows={payload.bookings}
              rowKey="id_booking"
              caption="Reservas de los espacios comunes"
            />
            <Pagination
              page={payload.page}
              totalPages={payload.total_pages}
              total={payload.total}
              limit={payload.limit}
              onPageChange={goToPage}
              onLimitChange={changeLimit}
              limits={[10, 20, 50]}
              disabled={loading}
            />
          </>
        )}
      </AsyncState>

      {/* Confirmación de la cancelación */}
      <ConfirmDialog {...dialogProps} />
    </section>
  );
}
