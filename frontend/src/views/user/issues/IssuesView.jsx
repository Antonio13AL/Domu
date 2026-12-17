import { useCallback, useEffect, useState } from "react";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { isApiError } from "../../../api/client.js";
import {
  changeIssueStatus,
  createIssueUpdate,
  listIssueUpdates,
} from "../../../api/issuesApi.js";
import OwnerGuard from "../../../components/guards/OwnerGuard.jsx";
import AsyncState from "../../../components/states/AsyncState.jsx";
import Alert from "../../../components/ui/Alert.jsx";
import Button from "../../../components/ui/Button.jsx";
import EmptyState from "../../../components/ui/EmptyState.jsx";
import Pagination from "../../../components/ui/Pagination.jsx";
import Select from "../../../components/ui/Select.jsx";
import Skeleton from "../../../components/ui/Skeleton.jsx";
import { useApi } from "../../../hooks/useApi.jsx";
import { useAuth } from "../../../hooks/useAuth.jsx";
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
  getIssueCategoryLabel,
  getIssueStatusLabel,
  getPriorityLabel,
  getRelativeTimeLabel,
  toLocalTimestamps,
} from "../../../utils/formatters.js";
import styles from "./IssuesView.module.css";
import useIssuesCounts from "../../../hooks/useIssuesCounts.js";
import useIssuesQuery from "../../../hooks/useIssuesQuery.js";
import SearchIcon from "../../../assets/issues/search.svg?react";
import SortIcon from "../../../assets/issues/sort.svg?react";
import DownloadIcon from "../../../assets/issues/download.svg?react";
import PlusIcon from "../../../assets/issues/plus.svg?react";
import ShareIcon from "../../../assets/issues/share.svg?react";
import LocationIcon from "../../../assets/issues/location.svg?react";
import ClockIcon from "../../../assets/issues/clock.svg?react";
import ActivityIcon from "../../../assets/issues/activity.svg?react";
import AlertIcon from "../../../assets/issues/alert.svg?react";
import RepairIcon from "../../../assets/issues/repair.svg?react";
import CheckIcon from "../../../assets/issues/check.svg?react";
import SendIcon from "../../../assets/issues/send.svg?react";
import ChevronIcon from "../../../assets/issues/chevron.svg?react";
import TimelineIcon from "../../../assets/issues/timeline.svg?react";
import PhotoIcon from "../../../assets/issues/photo.svg?react";
import TerminalIcon from "../../../assets/issues/terminal.svg?react";
import FileIcon from "../../../assets/issues/file.svg?react";

/**
 * Módulo de incidencias (`/issues`) en un único fichero.
 */

   /* Iconos en línea del módulo */
/**
 * Iconos en línea del módulo de incidencias.
 */




















   /* Tarjetas métricas */
/**
 * Fila de tarjetas métricas del listado de incidencias.
 *
 * @param {Object} props
 * @param {Record<string, number>|null} [props.counts] - Recuentos por estado.
 * @param {number|null} [props.urgent] - Incidencias con prioridad `URGENT`.
 * @param {boolean} [props.loading] - ¿Sigue calculándose?
 * @returns {JSX.Element|null} Fila de tarjetas o `null` sin datos.
 */
function IssuesMetrics({ counts, urgent, loading = false }) {
  if (!counts) {
    if (!loading) return null;
    return (
      <section className={styles.metrics} aria-labelledby="issues-metrics-title">
        <h2 id="issues-metrics-title" className="sr-only">
          Indicadores de incidencias
        </h2>
        <div className={styles.metricsGrid}>
          {[0, 1, 2, 3].map((n) => (
            <Skeleton key={n} variant="rect" height="8.5rem" />
          ))}
        </div>
      </section>
    );
  }

  const total =
    Object.values(counts).reduce((sum, value) => sum + value, 0) || 0;
  const active = (counts.PENDING ?? 0) + (counts.IN_PROGRESS ?? 0);
  const share = (value) =>
    total > 0 ? Math.round((value / total) * 100) : 0;
  const pad = (value) => String(value).padStart(2, "0");

  const cards = [
    {
      key: "active",
      label: "Total activas",
      value: active,
      pill: `${total} registradas`,
      tone: styles["tone-info"],
      icon: <ActivityIcon width={16} height={16} />,
      bar: share(active),
    },
    {
      key: "urgent",
      label: "Urgencia alta",
      value: urgent ?? 0,
      pill: (urgent ?? 0) > 0 ? "Atención inmediata" : "Sin urgencias",
      tone: styles["tone-danger"],
      icon: <AlertIcon width={16} height={16} />,
      bar: share(urgent ?? 0),
    },
    {
      key: "progress",
      label: "En reparación",
      value: counts.IN_PROGRESS ?? 0,
      pill: "En curso",
      tone: styles["tone-primary"],
      icon: <RepairIcon width={16} height={16} />,
      bar: share(counts.IN_PROGRESS ?? 0),
    },
    {
      key: "resolved",
      label: "Resueltas",
      value: counts.RESOLVED ?? 0,
      pill: "Histórico",
      tone: styles["tone-success"],
      icon: <CheckIcon width={16} height={16} />,
      bar: share(counts.RESOLVED ?? 0),
    },
  ];

  return (
    <section className={styles.metrics} aria-labelledby="issues-metrics-title">
      <h2 id="issues-metrics-title" className="sr-only">
        Indicadores de incidencias
      </h2>
      <div className={styles.metricsGrid}>
        {cards.map((card) => (
          <article
            key={card.key}
            className={`${styles.metricCard} ${card.tone}`}
          >
            <div className={styles.top}>
              <span className={styles.label}>{card.label}</span>
              <span className={styles.tile}>{card.icon}</span>
            </div>
            <div className={styles.valueRow}>
              <span className={styles.value}>{pad(card.value)}</span>
              <span className={styles.pill}>{card.pill}</span>
            </div>
            <div className={styles.bar} aria-hidden="true">
              <span
                className={styles.barFill}
                style={{ width: `${card.bar}%` }}
              />
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}

   /* Franja de búsqueda y filtros */
/** Valores de los enums del backend para los dos selectores. */
const PRIORITY_VALUES = ["LOW", "MEDIUM", "HIGH", "URGENT"];
const CATEGORY_VALUES = [
  "PLUMBING",
  "ELECTRICAL",
  "ELEVATOR",
  "CLEANING",
  "SECURITY",
  "OTHER",
];

/** Segmentos del control de estado (la referencia los muestra con recuento). */
const STATUS_TABS = [
  { value: "", label: "Todos", key: "ALL" },
  { value: "PENDING", label: "Pendiente", key: "PENDING" },
  { value: "IN_PROGRESS", label: "En curso", key: "IN_PROGRESS" },
  { value: "RESOLVED", label: "Resueltas", key: "RESOLVED" },
];

/**
 * Barra de búsqueda y filtros del listado de incidencias.
 *
 * @param {Object} props
 * @param {string} props.search - Texto de búsqueda actual.
 * @param {string} props.status - Filtro de estado activo.
 * @param {string} props.priority - Filtro de prioridad activo.
 * @param {string} props.category - Filtro de categoría activo.
 * @param {Record<string, number>|null} [props.counts] - Recuentos por estado.
 * @param {boolean} props.active - ¿Hay algún filtro o búsqueda activos?
 * @param {(value: string) => void} props.onSearchChange - Cambia la búsqueda.
 * @param {(key: string, value: string) => void} props.onFilterChange - Cambia un filtro.
 * @param {() => void} props.clearFilters - Restablece búsqueda y filtros.
 * @returns {JSX.Element} Franja de filtros.
 */
function IssuesFilters({
  search,
  status,
  priority,
  category,
  counts,
  active,
  onSearchChange,
  onFilterChange,
  clearFilters,
}) {
  const countOf = (key) => (counts && key in counts ? counts[key] : null);
  const allCount = counts
    ? Object.values(counts).reduce((sum, value) => sum + value, 0)
    : null;

  return (
    <div className={styles.strip}>
      <div className={styles.searchBox}>
        <span className={styles.searchIcon}>
          <SearchIcon width={16} height={16} />
        </span>
        <label className="sr-only" htmlFor="issues-search">
          Buscar
        </label>
        <input
          id="issues-search"
          className={styles.search}
          type="search"
          value={search}
          placeholder="Filtrar por título o descripción…"
          onChange={(event) => onSearchChange(event.target.value)}
        />
        <kbd className={styles.kbd}>⌘F</kbd>
      </div>

      <div
        className={styles.tabs}
        role="group"
        aria-label="Filtrar por estado"
      >
        {STATUS_TABS.map((tab) => {
          const count = tab.key === "ALL" ? allCount : countOf(tab.key);
          const pressed = status === tab.value;
          return (
            <button
              key={tab.key}
              type="button"
              className={`${styles.tab} ${pressed ? styles["tab--active"] : ""}`}
              aria-pressed={pressed}
              onClick={() => onFilterChange("status", tab.value)}
            >
              {tab.label}
              {count !== null ? ` (${count})` : ""}
            </button>
          );
        })}
      </div>

      <div className={styles.selects}>
        <span className={styles.selectWrap}>
          <span className={styles.prefix} aria-hidden="true">
            Categoría:
          </span>
          <label className="sr-only" htmlFor="issues-category">
            Categoría
          </label>
          <select
            id="issues-category"
            className={styles.select}
            value={category}
            onChange={(event) => onFilterChange("category", event.target.value)}
          >
            <option value="">Todas</option>
            {CATEGORY_VALUES.map((value) => (
              <option key={value} value={value}>
                {getIssueCategoryLabel(value)}
              </option>
            ))}
          </select>
          <span className={styles.chevron}>
            <ChevronIcon width={14} height={14} />
          </span>
        </span>

        <span className={styles.selectWrap}>
          <span className={styles.prefix} aria-hidden="true">
            Urgencia:
          </span>
          <label className="sr-only" htmlFor="issues-priority">
            Prioridad
          </label>
          <select
            id="issues-priority"
            className={styles.select}
            value={priority}
            onChange={(event) => onFilterChange("priority", event.target.value)}
          >
            <option value="">Todas</option>
            {PRIORITY_VALUES.map((value) => (
              <option key={value} value={value}>
                {getPriorityLabel(value)}
              </option>
            ))}
          </select>
          <span className={styles.chevron}>
            <ChevronIcon width={14} height={14} />
          </span>
        </span>

        {active ? (
          <Button variant="ghost" onClick={clearFilters}>
            Limpiar filtros
          </Button>
        ) : null}
      </div>
    </div>
  );
}

   /* Cola priorizada */
/** Variante de color de la píldora de prioridad. */
const PRIORITY_TONES = Object.freeze({
  URGENT: styles["priority--danger"],
  HIGH: styles["priority--warning"],
  MEDIUM: styles["priority--neutral"],
  LOW: styles["priority--neutral"],
});

/** Variante de color del punto de estado. */
const STATUS_TONES = Object.freeze({
  PENDING: styles["status--warning"],
  IN_PROGRESS: styles["status--info"],
  RESOLVED: styles["status--success"],
  REJECTED: styles["status--danger"],
});

/**
 * Iniciales del técnico para el avatar del pie (máx. dos palabras).
 *
 * @param {string|null|undefined} name - Nombre del técnico asignado.
 * @returns {string} Iniciales o `—` sin técnico.
 */
function technicianInitials(name) {
  if (!name) return "—";
  return name
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => word[0])
    .join("")
    .toUpperCase();
}

/**
 * Cola priorizada de incidencias (panel izquierdo del maestro-detalles).
 *
 * @param {Object} props
 * @param {object[]} props.issues - Incidencias de la página actual.
 * @param {number|null} props.selectedId - Identificador seleccionado.
 * @param {number} props.total - Total de registros de la consulta.
 * @param {'asc'|'desc'} props.order - Orden actual de la cola.
 * @param {() => void} props.onToggleSort - Invierte el orden.
 * @returns {JSX.Element} Cabecera de cola y lista de tarjetas.
 */
function IssueQueue({ issues, selectedId, total, order, onToggleSort }) {
  const location = useLocation();
  const [searchParams] = useSearchParams();

  /** Enlace de selección: conserva el resto de la URL. */
  const hrefFor = (issueId) => {
    const next = new URLSearchParams(searchParams);
    next.set("issue", String(issueId));
    const query = next.toString();
    return query ? `${location.pathname}?${query}` : location.pathname;
  };

  return (
    <div className={styles.queue}>
      <div className={styles.head}>
        <span className={styles.headLabel}>
          Cola priorizada • {total} registros
        </span>
        <button type="button" className={styles.sort} onClick={onToggleSort}>
          <SortIcon width={14} height={14} />
          {order === "desc" ? "Más recientes" : "Más antiguas"}
        </button>
      </div>

      <ul className={styles.list} aria-label="Cola priorizada de incidencias">
        {issues.map((issue) => {
          const selected = issue.id_issue === selectedId;
          const priorityClass =
            PRIORITY_TONES[issue.priority] ?? styles["priority--neutral"];
          const statusClass =
            STATUS_TONES[issue.status] ?? styles["status--warning"];
          return (
            <li key={issue.id_issue} className={styles.item}>
              <Link
                className={`${styles.card} ${
                  selected ? styles["card--selected"] : ""
                }`}
                to={hrefFor(issue.id_issue)}
                aria-current={selected ? "true" : undefined}
              >
                <span
                  className={`${styles.accent} ${
                    issue.priority === "URGENT"
                      ? styles["accent--danger"]
                      : styles["accent--info"]
                  }`}
                  aria-hidden="true"
                />
                <span className={styles.cardTop}>
                  <span className={styles.id}>#{issue.id_issue}</span>
                  <span className={`${styles.priority} ${priorityClass}`}>
                    {getPriorityLabel(issue.priority)}
                  </span>
                  <time className={styles.time} dateTime={issue.created_at}>
                    {getRelativeTimeLabel(issue.created_at)}
                  </time>
                </span>

                <span className={styles.cardTitle}>{issue.title}</span>

                <span className={styles.meta}>
                  <span className={styles.location}>
                    <LocationIcon width={14} height={14} />
                    {issue.location || getIssueCategoryLabel(issue.category)}
                  </span>
                  <span className={`${styles.status} ${statusClass}`}>
                    <span className={styles.dot} aria-hidden="true" />
                    {getIssueStatusLabel(issue.status)}
                  </span>
                </span>

                {selected ? (
                  <span className={styles.footer}>
                    <span className={styles.avatar} aria-hidden="true">
                      {technicianInitials(issue.assigned_technician)}
                    </span>
                    <span className={styles.technician}>
                      {issue.assigned_technician ?? "Sin técnico asignado"}
                    </span>
                    <span className={styles.schedule}>
                      {issue.resolved_at
                        ? `Resuelta ${formatDate(issue.resolved_at)}`
                        : `Alta ${formatDate(issue.created_at)}`}
                    </span>
                  </span>
                ) : null}
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

   /* Registro de comunicaciones de una incidencia */
/**
 * Registro de comunicaciones de una incidencia + campo de envío.
 *
 * @param {Object} props
 * @param {number|string} props.issueId - Incidencia de la que mostrar el historial.
 * @param {boolean} props.canComment - ¿Puede el usuario actual comentar?
 * @returns {JSX.Element} Bloque de historial y formulario de comentario.
 */
function IssueUpdatesLog({ issueId, canComment }) {
  // `useApi` antepone el contexto `{ signal }`: el envoltorio recoloca los argumentos para que la función de la API reciba el id primero.
  const fetchUpdates = useCallback(
    async (options, id) => {
      const payload = await listIssueUpdates(id, options);
      // Estándar de fechas: timestamps del backend en hora local.
      return {
        ...payload,
        updates: (payload.updates ?? []).map(toLocalTimestamps),
      };
    },
    [],
  );
  const { data, loading, error, execute } = useApi(fetchUpdates, {
    immediate: false,
  });
  const showToast = useUiStore((state) => state.showToast);
  const [comment, setComment] = useState("");
  const [sending, setSending] = useState(false);
  const [postError, setPostError] = useState(null);

  // El historial se recarga con cada cambio de incidencia.
  useEffect(() => {
    execute(issueId);
  }, [issueId, execute]);
  const handleSubmit = async (event) => {
    event.preventDefault();
    const text = comment.trim();
    if (!text) return;
    setSending(true);
    setPostError(null);
    try {
      await createIssueUpdate(issueId, { comment: text });
      setComment("");
      showToast({ message: "Actualización enviada", type: "success" });
      execute(issueId);
    } catch (err) {
      setPostError(
        isApiError(err)
          ? err.message
          : "No se pudo enviar la actualización.",
      );
    } finally {
      setSending(false);
    }
  };

  return (
    <div className={styles.logBlock}>
      <div className={styles.logHead}>
        <span className={styles.logLabel}>
          <TerminalIcon width={16} height={16} />
          Registro de comunicaciones
        </span>
        <span className={styles.note}>Historial de la incidencia</span>
      </div>

      <AsyncState
        loading={loading}
        error={error}
        data={data}
        onRetry={() => execute(issueId)}
        isEmpty={(payload) => !payload?.updates?.length}
        empty={<p className={styles.empty}>Todavía no hay comunicaciones.</p>}
      >
        {(payload) => (
          <ul className={styles.log}>
            {payload.updates.map((update) => (
              <li key={update.id_issue_update} className={styles.logItem}>
                <div className={styles.logItemTop}>
                  <span className={styles.author}>
                    {update.author_name} {update.author_surname}
                  </span>
                  <time
                    className={styles.logTime}
                    dateTime={update.created_at}
                  >
                    {formatDateTime(update.created_at)}
                  </time>
                </div>
                <p className={styles.text}>{update.comment}</p>
              </li>
            ))}
          </ul>
        )}
      </AsyncState>

      {postError ? (
        <Alert variant="danger" role="alert">
          {postError}
        </Alert>
      ) : null}

      <form className={styles.form} onSubmit={handleSubmit}>
        <label className="sr-only" htmlFor="issue-comment">
          Actualización o instrucción oficial
        </label>
        <input
          id="issue-comment"
          className={styles.input}
          type="text"
          maxLength={500}
          value={comment}
          disabled={!canComment || sending}
          placeholder={
            canComment
              ? "Escribir una actualización o instrucción oficial…"
              : "Solo el autor o el presidente pueden comentar"
          }
          onChange={(event) => setComment(event.target.value)}
        />
        <button
          type="submit"
          className={styles.send}
          disabled={!canComment || sending || comment.trim() === ""}
        >
          <SendIcon width={14} height={14} />
          Enviar
        </button>
      </form>
    </div>
  );
}

   /* Ficha técnica */
/** Máquina de transiciones: espejo de la del backend. */
const ISSUE_TRANSITIONS = Object.freeze({
  PENDING: ["IN_PROGRESS", "REJECTED"],
  IN_PROGRESS: ["RESOLVED", "REJECTED"],
  RESOLVED: [],
  REJECTED: [],
});

/** Etapas de la traza (nombre fijo; la final cambia si se descarta). */
const STEP_LABELS = ["Reportada", "Revisada", "Asignada", "Reparación", "Cierre"];

/**
 * Estado de cada etapa según el estado de la incidencia.
 *
 * @param {string} status - Estado de la incidencia.
 * @returns {string[]} Estados por etapa.
 */
function stepStates(status) {
  switch (status) {
    case "RESOLVED":
      return ["done", "done", "done", "done", "done"];
    case "REJECTED":
      return ["done", "done", "stopped", "pending", "pending"];
    case "IN_PROGRESS":
      return ["done", "done", "done", "current", "pending"];
    default:
      return ["done", "current", "pending", "pending", "pending"];
  }
}

/**
 * Traza de la incidencia: etapas con su marca de tiempo real.
 *
 * @param {object} issue - Incidencia seleccionada.
 * @returns {{label: string, state: string, time: string|null}[]} Etapas.
 */
function buildSteps(issue) {
  const states = stepStates(issue.status);
  const times = [
    formatTime(issue.created_at),
    formatTime(issue.updated_at),
    issue.assigned_technician ? formatTime(issue.updated_at) : null,
    null,
    issue.resolved_at ? formatTime(issue.resolved_at) : null,
  ];
  return STEP_LABELS.map((label, index) => ({
    label: issue.status === "REJECTED" && index === 2 ? "Descartada" : label,
    state: states[index],
    time: times[index],
  }));
}

/**
 * Ficha técnica de la incidencia (panel derecho del maestro-detalles).
 *
 * @param {Object} props
 * @param {object} props.issue - Incidencia seleccionada de la cola.
 * @param {() => void} [props.onChanged] - Avisa tras un cambio de estado para que la vista refresque recuentos y cola.
 * @returns {JSX.Element|null} Panel de ficha o `null` sin incidencia.
 */
function IssueDossier({ issue, onChanged }) {
  const { user, hasRole } = useAuth();
  const showToast = useUiStore((state) => state.showToast);
  const [statusError, setStatusError] = useState(null);
  const [statusBusy, setStatusBusy] = useState(false);

  if (!issue) return null;

  const isPresident = hasRole("PRESIDENT");
  const isAuthor = user?.id_user === issue.id_user;
  const canEdit = isPresident || (isAuthor && issue.status === "PENDING");
  const canComment = isPresident || isAuthor;
  const transitions = ISSUE_TRANSITIONS[issue.status] ?? [];
  const forbidden =
    statusError && (statusError.status === 403 || statusError.code === "FORBIDDEN")
      ? statusError
      : null;
  const statusAlert =
    statusError && !forbidden
      ? isApiError(statusError)
        ? statusError.message
        : "No se pudo actualizar el estado."
      : null;
  const steps = buildSteps(issue);

  /** Aplica un estado nuevo (selector o acción rápida de la bandeja). */
  const handleStatus = async (next) => {
    setStatusBusy(true);
    setStatusError(null);
    try {
      await changeIssueStatus(issue.id_issue, next);
      showToast({
        message: `Estado actualizado: ${getIssueStatusLabel(next)}`,
        type: "success",
      });
      onChanged?.();
    } catch (err) {
      setStatusError(err);
    } finally {
      setStatusBusy(false);
    }
  };

  /** Copia el enlace actual de la ficha al portapapeles. */
  const copyLink = async () => {
    try {
      await navigator.clipboard?.writeText(window.location.href);
      showToast({ message: "Enlace de la ficha copiado", type: "success" });
    } catch {
      showToast({ message: "No se pudo copiar el enlace", type: "error" });
    }
  };

  const statusOptions = [
    {
      value: issue.status,
      label: getIssueStatusLabel(issue.status),
      disabled: true,
    },
    ...transitions.map((value) => ({
      value,
      label: getIssueStatusLabel(value),
    })),
  ];

  return (
    <aside
      className={styles.panel}
      aria-label="Ficha de la incidencia seleccionada"
    >
      <OwnerGuard error={forbidden}>
        {/* Cabecera técnica: identificador, prioridad y control */}
        <div className={styles.techHead}>
          <div className={styles.headText}>
            <div className={styles.idRow}>
              <span className={styles.idMono}>
                ID INCIDENCIA #{issue.id_issue}
              </span>
              <span className={styles.tier}>
                {getPriorityLabel(issue.priority)}
              </span>
            </div>
            <h2 className={styles.dossierTitle}>{issue.title}</h2>
          </div>
          <div className={styles.headActions}>
            {isPresident && transitions.length > 0 ? (
              <Select
                aria-label="Estado"
                value={issue.status}
                disabled={statusBusy}
                options={statusOptions}
                onChange={(event) => handleStatus(event.target.value)}
              />
            ) : (
              <span className={styles.statusPill}>
                {getIssueStatusLabel(issue.status)}
              </span>
            )}
                            {/* La cola solo selecciona en el panel: desde aquí se abre la ficha completa (visible para cualquier rol). */}
            <Link
              className={styles.openBtn}
              to={`/issues/${issue.id_issue}`}
            >
              Ver ficha completa
            </Link>
            <button
              type="button"
              className={styles.iconBtn}
              title="Copiar enlace de la ficha"
              onClick={copyLink}
            >
              <ShareIcon width={16} height={16} />
            </button>
          </div>
        </div>

        {statusAlert ? (
          <Alert variant="danger" role="alert">
            {statusAlert}
          </Alert>
        ) : null}

        {/* Rejilla de metadatos */}
        <dl className={styles.metaGrid}>
          <div className={styles.metaTile}>
            <dt className={styles.metaLabel}>Ubicación exacta</dt>
            <dd className={styles.metaValue}>
              {issue.location || "Sin ubicación registrada"}
            </dd>
            <dd className={styles.metaSub}>
              {getIssueCategoryLabel(issue.category)}
            </dd>
          </div>
          <div className={styles.metaTile}>
            <dt className={styles.metaLabel}>Reportado por</dt>
            <dd className={styles.metaValue}>
              {isAuthor ? "Tú" : `Vecino #${issue.id_user}`}
            </dd>
            <dd className={styles.metaSub}>
              Alta {formatDate(issue.created_at)}
            </dd>
          </div>
          <div className={styles.metaTile}>
            <dt className={styles.metaLabel}>Proveedor asignado</dt>
            <dd className={styles.metaValue}>
              {issue.assigned_technician || "Sin asignar"}
            </dd>
            <dd className={styles.metaSub}>
              Prioridad {getPriorityLabel(issue.priority)}
            </dd>
          </div>
          <div className={styles.metaTile}>
            <dt className={styles.metaLabel}>Tiempo est. resolución</dt>
            <dd className={styles.metaValue}>
              {issue.resolved_at
                ? formatDate(issue.resolved_at)
                : "Pendiente"}
            </dd>
            <dd className={styles.metaSub}>
              Actualizada {formatDate(issue.updated_at)}
            </dd>
          </div>
        </dl>

        {/* Descripción reportada */}
        <div className={styles.block}>
          <span className={styles.blockLabel}>
            <FileIcon width={16} height={16} />
            Descripción
          </span>
          <p className={styles.description}>{issue.description}</p>
        </div>

        {/* Traza de estados */}
        <div className={styles.stepper}>
          <div className={styles.stepperHead}>
            <span className={styles.blockLabel}>
              <TimelineIcon width={16} height={16} />
              Traza de la incidencia
            </span>
            <span className={styles.stepperNote}>
              {getIssueStatusLabel(issue.status)}
            </span>
          </div>
          <ol className={styles.steps}>
            {steps.map((step, index) => (
              <li
                key={`${step.label}-${index}`}
                className={`${styles.step} ${styles[`step--${step.state}`]}`}
              >
                <span className={styles.stepDot}>
                  {step.state === "done" ? (
                    <CheckIcon width={14} height={14} />
                  ) : step.state === "current" ||
                    step.state === "stopped" ? (
                    <RepairIcon width={14} height={14} />
                  ) : (
                    <ClockIcon width={14} height={14} />
                  )}
                </span>
                <span className={styles.stepLabel}>
                  {index + 1}. {step.label}
                </span>
                <span className={styles.stepTime}>
                  {step.time ? `${step.time}h` : "—"}
                </span>
              </li>
            ))}
          </ol>
        </div>

        {/* Evidencias: sin endpoint todavía */}
        <div className={styles.block}>
          <span className={styles.blockLabel}>
            <PhotoIcon width={16} height={16} />
            Evidencias fotográficas (0)
          </span>
          <p className={styles.mutedNote}>
            Todavía no hay evidencias adjuntas a esta incidencia.
          </p>
        </div>

        {/* Bitácora de comunicaciones */}
        <IssueUpdatesLog issueId={issue.id_issue} canComment={canComment} />

        {/* Bandeja de acciones */}
        <div className={styles.tray}>
          <div className={styles.auth}>
            <span className={styles.authLabel}>Autorizaciones DOMU:</span>
            <span className={styles.authChip}>
              {isPresident
                ? "Gestión completa"
                : canEdit
                  ? "Editable por ti"
                  : "Solo lectura"}
            </span>
          </div>
          <div className={styles.trayActions}>
            {canEdit ? (
              <Link className={styles.trayBtn} to={`/issues/${issue.id_issue}`}>
                Editar ficha
              </Link>
            ) : null}
            {isPresident && transitions.includes("REJECTED") ? (
              <button
                type="button"
                className={`${styles.trayBtn} ${styles["trayBtn--danger"]}`}
                disabled={statusBusy}
                onClick={() => handleStatus("REJECTED")}
              >
                Desestimar
              </button>
            ) : null}
            {isPresident && transitions.includes("RESOLVED") ? (
              <button
                type="button"
                className={`${styles.trayBtn} ${styles["trayBtn--success"]}`}
                disabled={statusBusy}
                onClick={() => handleStatus("RESOLVED")}
              >
                Marcar resuelta
              </button>
            ) : null}
          </div>
        </div>
      </OwnerGuard>
    </aside>
  );
}

   /* Vista del listado */

/**
 * Listado de incidencias de la comunidad (`/issues`).
 *
 * @returns {JSX.Element} Sección del listado con un único `h1`.
 */
export default function IssuesView() {
  useDocumentTitle("Incidencias");
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const {
    communityId,
    search,
    status,
    priority,
    category,
    order,
    data,
    loading,
    error,
    retry,
    goToPage,
    changeLimit,
    onSearchChange,
    onFilterChange,
    toggleOrder,
    clearFilters,
  } = useIssuesQuery();
  const membership = useCommunityStore(selectMembership);
  const community = useCommunityStore(selectCommunity);
  // La membresía (de la sesión o de `/auth/me`) manda; el detalle de la comunidad aporta el nombre cuando la sesión no lo trae.
  const communityName = membership?.name ?? community?.name ?? null;
  const active = Boolean(search || status || priority || category);
  const {
    counts,
    urgent,
    loading: countsLoading,
    refresh: refreshCounts,
  } = useIssuesCounts(communityId);

  // Si ningún origen trae el nombre de la comunidad, se pide su detalle una sola vez (mismo criterio que el panel de inicio).
  useEffect(() => {
    if (!communityId || communityName) return;
    if (useCommunityStore.getState().status === "loading") return;
    useCommunityStore.getState().loadCommunity(communityId).catch(() => {
      // Sin detalle el eyebrow se queda con la reserva.
    });
  }, [communityId, communityName]);

  // Atajos de la referencia: ⌘F/Ctrl+F enfoca la búsqueda y "N" abre el alta; nunca se disparan mientras se escribe en un campo.
  useEffect(() => {
    const onKeyDown = (event) => {
      const target = event.target;
      const typing =
        target instanceof HTMLElement &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable);
      const key = event.key.toLowerCase();
      if ((event.metaKey || event.ctrlKey) && key === "f") {
        event.preventDefault();
        document.getElementById("issues-search")?.focus();
        return;
      }
      if (!typing && !event.metaKey && !event.ctrlKey && !event.altKey && key === "n") {
        event.preventDefault();
        navigate("/issues/new");
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [navigate]);

  /** Refresca cola y recuentos (tras cambiar un estado). */
  const refreshAll = () => {
    retry();
    refreshCounts();
  };

  /** Exporta la página visible a CSV con separador y BOM europeos. */
  const exportCsv = () => {
    const header = [
      "ID",
      "Titulo",
      "Estado",
      "Prioridad",
      "Categoria",
      "Ubicacion",
      "Creada",
    ];
    const escape = (value) => `"${String(value ?? "").replace(/"/g, '""')}"`;
    const rows = (data?.issues ?? []).map((issue) => [
      issue.id_issue,
      issue.title,
      getIssueStatusLabel(issue.status),
      getPriorityLabel(issue.priority),
      getIssueCategoryLabel(issue.category),
      issue.location ?? "",
      formatDate(issue.created_at),
    ]);
    const csv = [header, ...rows]
      .map((row) => row.map(escape).join(";"))
      .join("\r\n");
    const blob = new Blob([`\uFEFF${csv}`], {
      type: "text/csv;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "incidencias.csv";
    anchor.click();
    URL.revokeObjectURL(url);
  };

  if (!communityId) {
    return (
      <section className={styles.view}>
        <h1 className={styles.title}>Incidencias</h1>
        <EmptyState title="Sin comunidad asignada">
          Tu cuenta no tiene una comunidad activa. Pide una invitación al
          presidente para ver las incidencias.
        </EmptyState>
      </section>
    );
  }

  return (
    <section className={styles.view} aria-labelledby="issues-title">
      <header className={styles.header}>
        <div className={styles.headerText}>
          <p className={styles.eyebrow}>
            <span className={styles.eyebrowMain}>
              {communityName ? `Comunidad ${communityName}` : "Avisos y averías"}
            </span>
            <span className={styles.eyebrowDot} aria-hidden="true" />
            <span className={styles.live}>
              <span className={styles.liveDot} aria-hidden="true" />
              Seguimiento en vivo
            </span>
          </p>
          <h1 id="issues-title" className={styles.title}>
            Gestión de Incidencias y Averías
          </h1>
          <p className={styles.lead}>
            Trazabilidad de averías y avisos de tu comunidad, con asignación
            de técnicos y seguimiento hasta el cierre.
          </p>
        </div>
        <div className={styles.headerActions}>
          <Button
            variant="secondary"
            onClick={exportCsv}
            disabled={!data?.issues?.length}
          >
            <DownloadIcon width={16} height={16} />
            Exportar CSV
          </Button>
          <Link className={styles.primaryAction} to="/issues/new">
            <PlusIcon width={16} height={16} />
            Reportar nueva incidencia
          </Link>
        </div>
      </header>

      <IssuesMetrics counts={counts} urgent={urgent} loading={countsLoading} />

      <IssuesFilters
        search={search}
        status={status}
        priority={priority}
        category={category}
        counts={counts}
        active={active}
        onSearchChange={onSearchChange}
        onFilterChange={onFilterChange}
        clearFilters={clearFilters}
      />

      <AsyncState
        loading={loading}
        error={error}
        data={
          data
            ? { ...data, issues: (data.issues ?? []).map(toLocalTimestamps) }
            : data
        }
        onRetry={retry}
        isEmpty={(payload) => !payload?.issues?.length}
        empty={
          <EmptyState title="Sin incidencias">
            Cuando tu comunidad abra incidencias, aparecerán aquí.
          </EmptyState>
        }
      >
        {(payload) => {
          const requestedId = Number(searchParams.get("issue")) || null;
          const selected =
            payload.issues.find((issue) => issue.id_issue === requestedId) ??
            payload.issues[0] ??
            null;
          return (
            <div className={styles.grid}>
              <div className={styles.queueCol}>
                <IssueQueue
                  issues={payload.issues}
                  selectedId={selected?.id_issue ?? null}
                  total={payload.total}
                  order={order}
                  onToggleSort={toggleOrder}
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
              </div>
              <div className={styles.dossierCol}>
                <IssueDossier issue={selected} onChanged={refreshAll} />
              </div>
            </div>
          );
        }}
      </AsyncState>
    </section>
  );
}
