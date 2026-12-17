import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { cancelBooking, getBookings, getAvailability } from "../../../api/bookingsApi.js";;
import { isApiError } from "../../../api/client.js";
import FileIcon from "../../../assets/file.svg?react";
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
import {
  addDaysIso,
  formatDate,
  formatTime,
  getBookingStatusLabel,
  toLocalSchedule,
  todayIso,
} from "../../../utils/formatters.js";
import { ROLES } from "../../../utils/permissions.js";
import { hasStarted } from "../../../utils/bookingTime.js";
import styles from "./BookingsView.module.css";
import { getSpaceIcon } from "../../../components/ui/spaceIcon.jsx";
import { useSpacesQuery } from "../../../hooks/useSpacesQuery.jsx";
import CalendarIcon from "../../../assets/calendar.svg?react";
import ChevronRightIcon from "../../../assets/chevron_right.svg?react";
import Skeleton from "../../../components/ui/Skeleton.jsx";
import SortControl from "../../../components/ui/SortControl.jsx";
import { BOOKING_MAX_ADVANCE_DAYS } from "../../../utils/constants.js";

/** Estado inicial de la paginación mientras la URL no lo indique. */
const DEFAULT_LIMIT = 20;

/** Criterios de ordenación del listado (el activo vive en la URL). */
const SORT_PRESETS = Object.freeze([
  {
    value: "start",
    label: "Fecha y hora de inicio",
    sort: "start",
    defaultOrder: "asc",
  },
  {
    value: "recent",
    label: "Más recientes",
    sort: "created_at",
    defaultOrder: "desc",
  },
  {
    value: "created",
    label: "Fecha de creación",
    sort: "created_at",
    defaultOrder: "asc",
  },
]);

/** Lista blanca de criterios admitidos en la URL. */
const SORT_VALUES = Object.freeze(SORT_PRESETS.map((preset) => preset.value));

/**
 * Construye los query params de la consulta (función pura, fuera del componente).
 *
 * @param {Object} params
 * @param {number} params.page - Página solicitada.
 * @param {number} params.limit - Tamaño de página.
 * @param {string} [params.status] - Filtro de estado.
 * @param {string} [params.space] - Filtro por nombre de espacio.
 * @param {number|null} [params.userId] - `id_user` cuando solo se ven reservas propias.
 * @param {string} [params.sort] - Campo de orden (lista blanca del backend).
 * @param {"asc"|"desc"} [params.order] - Sentido del orden.
 * @returns {Record<string, unknown>} Query params de la petición.
 */
function buildQueryParams({ page, limit, status, space, userId, sort, order }) {
  const query = { page, limit };
  if (status) query.status = status;
  if (space) query.space_name = space;
  if (userId != null) query.id_user = userId;
  if (sort) query.sort = sort;
  if (order) query.order = order;
  return query;
}

/** Variantes del `Badge` por estado de reserva (azul, verde, gris). */
const STATUS_VARIANTS = Object.freeze({
  IN_PROGRESS: "info",
  COMPLETED: "success",
  CANCELLED: "neutral",
});

/** Estados del enum del backend, en el orden en que se muestran. */
const STATUS_VALUES = ["IN_PROGRESS", "COMPLETED", "CANCELLED"];

/** Opciones del filtro de estado, con "Todos" como primera. */
const STATUS_OPTIONS = [
  { value: "", label: "Todos los estados" },
  ...STATUS_VALUES.map((value) => ({
    value,
    label: getBookingStatusLabel(value),
  })),
];

/**
 * Leyenda de estados que acompaña al listado (siempre visible),
 */
const LEGEND = STATUS_VALUES.map((value) => ({
  value,
  label: getBookingStatusLabel(value),
}));

/**
 * Fecha de la fila en formato corto con relativo para hoy/mañana.
 *
 * @param {string} iso - Fecha `YYYY-MM-DD`.
 * @returns {string} «Hoy, 14 Nov», «Mañana, 15 Nov» o «20 Dic» (vacío si no es fecha).
 */
function relativeDate(iso) {
  if (typeof iso !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return "";

  const [year, month, day] = iso.split("-").map(Number);
  const formatted = new Intl.DateTimeFormat("es-ES", {
    day: "numeric",
    month: "short",
  }).format(new Date(year, month - 1, day));
  // «14 nov» → «14 Nov».
  const [dayPart, monthPart] = formatted.split(" ");
  const short = `${dayPart} ${monthPart.charAt(0).toUpperCase()}${monthPart.slice(1)}`;

  const today = todayIso();
  if (iso === today) return `Hoy, ${short}`;
  if (iso === addDaysIso(today, 1)) return `Mañana, ${short}`;
  return short;
}

/**
 * Acciones disponibles en una fila según quién mira y su estado.
 *
 * @param {{id_user: number, status: string, booking_date: string, start_time: string}} row - Fila de la reserva.
 * @param {Object} context
 * @param {number|null} context.currentUserId - Identificador de la sesión.
 * @param {boolean} context.isPresident - ¿La sesión es de presidente?
 * @returns {{key: "DETAIL"|"EDIT"|"CANCELLED", label: string}[]} Acciones de la fila, siempre empezando por «Ver Detalles».
 */
function getRowActions(row, { currentUserId, isPresident }) {
  const active = row.status === "IN_PROGRESS";
  const editable = active && !hasStarted(row);
  const isOwn = row.id_user === currentUserId;
  // El detalle lo admite el autor o el presidente en cualquier estado (es el primer botón de la fila).
  const detail = [{ key: "DETAIL", label: "Ver Detalles" }];

  if (isPresident) {
    const edit = editable ? [{ key: "EDIT", label: "Editar" }] : [];
    // El presidente cancela cualquier reserva en curso (también la que ya empezó); el backend lo admite.
    const cancel = active ? [{ key: "CANCELLED", label: "Cancelar" }] : [];
    return [...detail, ...edit, ...cancel];
  }

  // Autor: editar y cancelar solo mientras no haya empezado.
  return isOwn
    ? [
        ...detail,
        ...(editable ? [{ key: "EDIT", label: "Editar" }] : []),
        ...(editable ? [{ key: "CANCELLED", label: "Cancelar" }] : []),
      ]
    : detail;
}

/** Texto del botón mientras la petición está en vuelo. */
const BUSY_LABELS = Object.freeze({
  CANCELLED: "Cancelando…",
});

/** Clase de CSS por acción (nombres en minúsculas, convención kebab-case). */
const ACTION_STYLE = Object.freeze({
  DETAIL: "action--detail",
  EDIT: "action--edit",
  CANCELLED: "action--cancel",
});

/** Copia del diálogo y del toast por acción. */
const RESOLVE_COPY = Object.freeze({
  CANCELLED: {
    verb: "Cancelar",
    title: "Cancelar reserva",
    confirmLabel: "Sí, cancelar",
    past: "cancelada",
    failure: "cancelar la reserva",
  },
});

/**
 * Define las columnas del listado.
 *
 * @param {Object} context
 * @param {number|null} context.currentUserId - Identificador de la sesión.
 * @param {string} [context.userName] - Nombre de la sesión (fila propia).
 * @param {string|null} [context.housing] - Vivienda de la sesión.
 * @param {boolean} context.isPresident - ¿La sesión es de presidente?
 * @param {string|null} context.busyKey - Fila/acción en curso (`id:estado`).
 * @param {(booking: object, nextStatus: string) => void} context.onAction - Abre el diálogo.
 * @returns {object[]} Definición de columnas (compartida por tabla y tarjetas).
 */
function buildColumns({
  currentUserId,
  userName,
  housing,
  isPresident,
  busyKey,
  onAction,
}) {
  return [
    {
      key: "space_name",
      header: "Instalación",
      primary: true,
      render: (row) => {
        const Icon = getSpaceIcon(row.space_name);
        return (
          <span className={styles.install}>
            <span className={styles["install-icon"]} aria-hidden="true">
              <Icon />
            </span>
            <span className={styles["install-name"]}>{row.space_name}</span>
          </span>
        );
      },
    },
    {
      key: "fecha",
      header: "Fecha y Turno",
      render: (row) => (
        <span className={styles["date-cell"]}>
          <span className={styles["date-relative"]}>
            {relativeDate(row.booking_date)}
          </span>
          <span className={styles.time}>
            {formatTime(row.start_time)} — {formatTime(row.end_time)}
          </span>
        </span>
      ),
    },
    {
      key: "residente",
      header: "Residente / Vivienda",
      render: (row) =>
        row.id_user === currentUserId ? (
          <span className={styles.resident}>
            <span>
              {userName || "Tu reserva"}
              {housing ? ` · ${housing}` : ""}
            </span>
            <span className={styles["resident-tag"]}>Tú</span>
          </span>
        ) : (
          <span className={styles.resident}>Vecino #{row.id_user}</span>
        ),
    },
    {
      key: "status",
      header: "Estado",
      // El backend ya marca `COMPLETED` al superar `end_time` (listado y detalle lo renuevan antes de responder), así que la vista solo traduce el estado a etiqueta y variante.
      render: (row) => (
        <Badge variant={STATUS_VARIANTS[row.status] ?? "neutral"}>
          {getBookingStatusLabel(row.status)}
        </Badge>
      ),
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
 * Listado de reservas de los espacios comunes.
 *
 * @returns {JSX.Element} Sección del listado con un único `h1`.
 */
export default function BookingsView() {
  useDocumentTitle("Reservas");
  const membership = useCommunityStore(selectMembership);
  const communityId = membership?.id_community ?? null;
  // Catálogo real que consumen las tarjetas de disponibilidad.
  const spaces = useSpacesQuery(communityId);
  const { user, role } = useAuth();
  const isPresident = role === ROLES.PRESIDENT;

  /** Fila/acción en curso (`id:estado`), para el texto del botón. */
  const [busyKey, setBusyKey] = useState(null);

  /** Diálogo de confirmación y aviso de resultado. */
  const { confirm, dialogProps } = useConfirm();
  const showToast = useUiStore((state) => state.showToast);
  const navigate = useNavigate();

  const [searchParams, setSearchParams] = useSearchParams();
  const page = Math.max(1, Number(searchParams.get("page")) || 1);
  const limit = Math.max(1, Number(searchParams.get("limit")) || DEFAULT_LIMIT);
  const status = searchParams.get("status") ?? "";
  const space = (searchParams.get("space") ?? "").trim();
  // Orden (lista blanca en la URL): criterio + dirección.
  const rawSort = searchParams.get("sort") ?? "";
  const sortValue = SORT_VALUES.includes(rawSort)
    ? rawSort
    : SORT_PRESETS[0].value;
  const preset =
    SORT_PRESETS.find((item) => item.value === sortValue) ?? SORT_PRESETS[0];
  const rawOrder = searchParams.get("order") ?? "";
  const effectiveOrder =
    rawOrder === "asc" || rawOrder === "desc" ? rawOrder : preset.defaultOrder;

  // Alcance por rol: el vecino solo ve sus reservas y el presidente, todas las de la comunidad.
  const userId = isPresident || user?.id_user == null ? null : user.id_user;

  const fetchBookings = useCallback(
    async (options, requestedPage, requestedLimit) => {
      const data = await getBookings(
        communityId,
        buildQueryParams({
          page: requestedPage,
          limit: requestedLimit,
          status,
          space,
          userId,
          sort: preset.sort,
          order: effectiveOrder,
        }),
        options,
      );
      // Estándar de fechas: la API vive en UTC y el usuario navega en su zona (la disponibilidad NO se toca: es día calendario).
      return {
        ...data,
        bookings: (data.bookings ?? []).map((row) =>
          toLocalSchedule(row, { dateKey: "booking_date" }),
        ),
      };
    },
    [communityId, status, space, userId, preset.sort, effectiveOrder],
  );
  const { data, loading, error, execute } = useApi(fetchBookings, {
    immediate: false,
  });

  // La URL manda: cada cambio de página, límite, filtro u orden reconsulta con cancelación de la petición anterior. `status`, `space` y el orden van en las dependencias porque `execute` tiene identidad estable.
  useEffect(() => {
    if (!communityId) return;
    execute(page, limit);
  }, [communityId, page, limit, status, space, preset.sort, effectiveOrder, execute]);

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
   * Ejecuta la acción de una fila: `DETAIL` y `EDIT` abren el detalle
   *
   * @param {{id_booking: number, space_name: string, booking_date: string}} booking - Reserva.
   * @param {"DETAIL"|"EDIT"|"CANCELLED"} nextStatus - Acción elegida (`DETAIL`/`EDIT` navegan).
   */
  const handleAction = async (booking, nextStatus) => {
    // Editar y ver el detalle no piden confirmación: solo navegan.
    if (nextStatus === "DETAIL") {
      navigate(`/bookings/${booking.id_booking}`);
      return;
    }
    if (nextStatus === "EDIT") {
      navigate(`/bookings/${booking.id_booking}/edit`);
      return;
    }
    const copy = RESOLVE_COPY.CANCELLED;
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
      // Cancelar reutiliza el DELETE (autor o presidente).
      await cancelBooking(booking.id_booking);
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
    userName: user?.name,
    housing: membership?.housing ?? null,
    isPresident,
    busyKey,
    onAction: handleAction,
  });

  // Recuento de reservas aún activas (en curso) de la página cargada: es lo que muestra la píldora de la cabecera. Las pasadas ya llegan como `COMPLETED` (el listado las renueva antes de responder).
  const activeCount = (data?.bookings ?? []).filter(
    (booking) => booking.status === "IN_PROGRESS",
  ).length;

  /** Fila propia resaltada en verde. */
  const rowClassName = (row) =>
    row.id_user === user?.id_user ? styles["row--own"] : undefined;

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
          Consulta los turnos reservados en los espacios comunes y su
          estado. Las reservas nacen en curso y el sistema las completa
          al terminar el turno.
        </p>
      </div>

      <div className={styles["header-actions"]}>
        {/* Recuento real de la página cargada (según filtros y rol). */}
        <span className={styles["count-pill"]}>
          <span className={styles["count-dot"]} aria-hidden="true" />
          Activas: <strong>{activeCount}</strong>
        </span>
        <Link className={styles.action} to="/bookings/new">
          Nueva reserva
        </Link>
      </div>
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

      {/* Cabecera de la sección de listado (icono + título + contador). */}
      <div className={styles["section-head"]}>
        <div className={styles["section-title"]}>
          <FileIcon className={styles["section-icon"]} aria-hidden="true" />
          <h2 className={styles["section-heading"]}>Reservas de la Comunidad</h2>
        </div>
        <span className={styles["section-pill"]}>
          {data?.total ?? 0} {data?.total === 1 ? "REGISTRO" : "REGISTROS"}
        </span>
      </div>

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

      {/* Disponibilidad en tarjetas: horas libres/ocupadas por espacio. */}
      <SpaceHoursBoard communityId={communityId} spaces={spaces} />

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
        {/* Orden del listado (criterio + inversión). */}
        <SortControl
          id="bookings-sort"
          options={SORT_PRESETS}
          value={sortValue}
          order={effectiveOrder}
          onChange={(nextSort, nextOrder) =>
            updateParams({ sort: nextSort, order: nextOrder, page: 1 })
          }
        />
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
              rowClassName={rowClassName}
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
 * @param {{name: string, capacity?: number, equipment?: string|null, slot_minutes?: number}[]|null} props.spaces Catálogo real (`useSpacesQuery`): `null` mientras carga.
 * @returns {JSX.Element|null} Sección con las tarjetas o `null` sin catálogo.
 */
function SpaceHoursBoard({ communityId, spaces }) {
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
      <header className={styles["board-header"]}>
        <div className={styles["board-header-title"]}>
          <span className={styles["board-header-icon"]} aria-hidden="true">
            <CalendarIcon />
          </span>
          <h2 id="space-hours-title" className={styles["board-title"]}>
            Espacios y Turnos Disponibles
          </h2>
        </div>

        <div className={styles["board-header-meta"]}>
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
                // Icono propio de cada espacio (mismo que las tarjetas del alta).
                const Icon = getSpaceIcon(space.name);
                // Estado por turno (como en la rejilla del alta): reservado (ocupado) o, en la fecha de hoy, ya pasado. Los libres pasados dejan de contar como disponibles.
                const states = slots.map((slot) => {
                  const occupied = slot.status !== "FREE";
                  const past =
                    !occupied &&
                    hasStarted({
                      booking_date: date,
                      start_time: slot.start_time,
                    });
                  return { slot, occupied, past };
                });
                const free = states.filter(
                  (item) => !item.occupied && !item.past,
                ).length;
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
                          <Icon />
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
                    ) : (
                      <ul className={styles.chips}>
                        {states.slice(0, MAX_CHIPS).map((item, index) => {
                          const start = String(item.slot.start_time).slice(0, 5);
                          const stateClass = item.occupied
                            ? styles["chip--busy"]
                            : item.past
                              ? styles["chip--past"]
                              : null;
                          const stateLabel = item.occupied
                            ? "reservado"
                            : item.past
                              ? "pasado"
                              : "libre";
                          return (
                            <li
                              key={
                                item.slot.slot ?? `${item.slot.start_time}-${index}`
                              }
                              className={[styles.chip, stateClass]
                                .filter(Boolean)
                                .join(" ")}
                            >
                              {start}
                              <span className="sr-only">: {stateLabel}</span>
                            </li>
                          );
                        })}
                        {states.length > MAX_CHIPS ? (
                          <li className={styles["chip--more"]}>
                            +{states.length - MAX_CHIPS}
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
