import { useCallback, useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { isApiError } from "../../../api/client.js";
import {
  getIssue,
  changeIssueStatus,
  updateIssue,
  listIssueUpdates,
  createIssueUpdate,
} from "../../../api/issuesApi.js";
import OwnerGuard from "../../../components/guards/OwnerGuard.jsx";
import AsyncState from "../../../components/states/AsyncState.jsx";
import Alert from "../../../components/ui/Alert.jsx";
import Badge from "../../../components/ui/Badge.jsx";
import Button from "../../../components/ui/Button.jsx";
import Card from "../../../components/ui/Card.jsx";
import EmptyState from "../../../components/ui/EmptyState.jsx";
import FormField from "../../../components/ui/FormField.jsx";
import Input from "../../../components/ui/Input.jsx";
import ListRow from "../../../components/ui/ListRow.jsx";
import Select from "../../../components/ui/Select.jsx";
import Textarea from "../../../components/ui/Textarea.jsx";
import { useApi } from "../../../hooks/useApi.jsx";
import { useAuth } from "../../../hooks/useAuth.jsx";
import { useDocumentTitle } from "../../../hooks/useDocumentTitle.jsx";
import { useUiStore } from "../../../stores/uiStore.js";
import {
  formatDateTime,
  formatTime,
  getIssueCategoryLabel,
  getIssueStatusLabel,
  getPriorityLabel,
} from "../../../utils/formatters.js";
import {
  ISSUE_MAX_DESCRIPTION,
  ISSUE_MAX_TITLE,
  validateIssueForm,
} from "../../../utils/validators.js";
import styles from "./IssueDetailView.module.css";

/** Variante del `Badge` por estado de incidencia. */
const STATUS_VARIANTS = Object.freeze({
  PENDING: "warning",
  IN_PROGRESS: "info",
  RESOLVED: "success",
  REJECTED: "danger",
});

/**
 * Máquina de transiciones de estado: espejo de `ISSUE_TRANSITIONS`
 * del backend (`PENDING → IN_PROGRESS | REJECTED`,
 * `IN_PROGRESS → RESOLVED | REJECTED`; `RESOLVED` y `REJECTED` son
 * finales). La autoridad sigue siendo el servidor: ante una carrera
 * responde `409` y la vista lo muestra.
 */
const ISSUE_TRANSITIONS = Object.freeze({
  PENDING: ["IN_PROGRESS", "REJECTED"],
  IN_PROGRESS: ["RESOLVED", "REJECTED"],
  RESOLVED: [],
  REJECTED: [],
});

const CATEGORY_VALUES = [
  "PLUMBING",
  "ELECTRICAL",
  "ELEVATOR",
  "CLEANING",
  "SECURITY",
  "OTHER",
];
const PRIORITY_VALUES = ["LOW", "MEDIUM", "HIGH", "URGENT"];

const CATEGORY_OPTIONS = [
  { value: "", label: "Sin categoría" },
  ...CATEGORY_VALUES.map((value) => ({
    value,
    label: getIssueCategoryLabel(value),
  })),
];
const PRIORITY_OPTIONS = PRIORITY_VALUES.map((value) => ({
  value,
  label: getPriorityLabel(value),
}));

/** Etapas de la traza (mismo espejo que la ficha del listado). */
const STEP_LABELS = ["Reportada", "Revisada", "Asignada", "Reparación", "Cierre"];

/**
 * Estado de cada etapa según el estado de la incidencia.
 *
 * `done` completada, `current` en curso, `pending` pendiente y
 * `stopped` descartada (la traza se corta ahí).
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
 * Solo se fechan los hitos que el backend registra (alta, última
 * actualización, resolución); el resto queda sin hora en lugar de
 * inventarla.
 *
 * @param {object} issue - Incidencia cargada.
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
 * ¿Es un `403` del backend (no autorizado o no propietario)?
 *
 * @param {{status?: number, code?: string}|null|undefined} candidate - Error candidato.
 * @returns {boolean} `true` si hay que salir a `/403`.
 */
function isForbidden(candidate) {
  return Boolean(
    candidate &&
      (candidate.status === 403 || candidate.code === "FORBIDDEN"),
  );
}

/* ============================================================
   Iconos en línea del módulo
   ============================================================ */
/** Atributos comunes de los iconos (SVG local, sin fuentes). */
const ICON_ATTRS = {
  xmlns: "http://www.w3.org/2000/svg",
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 2,
  strokeLinecap: "round",
  strokeLinejoin: "round",
  "aria-hidden": true,
  focusable: false,
};

/**
 * Envoltorio de icono con tamaño uniforme.
 *
 * @param {Object} props
 * @param {number} [props.size=16] - Lado del icono en píxeles.
 * @param {import('react').ReactNode} props.children - Trazos.
 * @returns {JSX.Element} SVG decorativo.
 */
function Icon({ size = 16, children }) {
  return (
    <svg {...ICON_ATTRS} width={size} height={size}>
      {children}
    </svg>
  );
}

/** Flecha del enlace de vuelta. */
function ArrowLeftIcon({ size }) {
  return (
    <Icon size={size}>
      <path d="M19 12H5" />
      <path d="m11 6-6 6 6 6" />
    </Icon>
  );
}

/** Compartir la ficha (copia el enlace). */
function ShareIcon({ size }) {
  return (
    <Icon size={size}>
      <circle cx="18" cy="5" r="2.5" />
      <circle cx="6" cy="12" r="2.5" />
      <circle cx="18" cy="19" r="2.5" />
      <path d="m8.3 10.8 7.4-4.3M8.3 13.2l7.4 4.3" />
    </Icon>
  );
}

/** Documento de la descripción. */
function FileIcon({ size }) {
  return (
    <Icon size={size}>
      <path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8l-5-5Z" />
      <path d="M14 3v5h5" />
    </Icon>
  );
}

/** Hitos de la traza. */
function TimelineIcon({ size }) {
  return (
    <Icon size={size}>
      <circle cx="5" cy="6" r="2" />
      <circle cx="12" cy="12" r="2" />
      <circle cx="19" cy="18" r="2" />
      <path d="m6.6 7.4 3.8 3.8M13.6 13.6l3.8 3.8" />
    </Icon>
  );
}

/** Palomita de etapas completadas. */
function CheckIcon({ size }) {
  return (
    <Icon size={size}>
      <path d="m5 13 4 4 10-10" />
    </Icon>
  );
}

/** Ciclo de reparación en curso. */
function RepairIcon({ size }) {
  return (
    <Icon size={size}>
      <path d="M20.5 12a8.5 8.5 0 1 1-2.5-6" />
      <path d="M20.5 4v5h-5" />
    </Icon>
  );
}

/** Reloj de etapas pendientes. */
function ClockIcon({ size }) {
  return (
    <Icon size={size}>
      <circle cx="12" cy="12" r="8" />
      <path d="M12 8v4.5l3 1.5" />
    </Icon>
  );
}

/** Marco de fotografía de evidencias. */
function PhotoIcon({ size }) {
  return (
    <Icon size={size}>
      <rect x="3" y="5" width="18" height="14" rx="2" />
      <circle cx="9" cy="10" r="2" />
      <path d="m4 17 5-4 4 3 3-2 4 3" />
    </Icon>
  );
}

/** Consola de la bitácora. */
function TerminalIcon({ size }) {
  return (
    <Icon size={size}>
      <rect x="3" y="4" width="18" height="16" rx="2" />
      <path d="m7 9 3 3-3 3M13 15h4" />
    </Icon>
  );
}

/** Avión de papel del envío de comentarios. */
function SendIcon({ size }) {
  return (
    <Icon size={size}>
      <path d="m4 12 16-7-7 16-2.6-6.4L4 12Z" />
    </Icon>
  );
}

/* ============================================================
   Registro de comunicaciones de una incidencia
   ============================================================ */
/**
 * Registro de comunicaciones + campo de envío (mismo bloque que la
 * ficha del listado, con los estilos propios de esta vista).
 *
 * Usa el historial real de la API (`GET/POST /issues/:id/updates`):
 * cualquier miembro lee, y solo el autor o el presidente escriben.
 *
 * @param {Object} props
 * @param {number|string} props.issueId - Incidencia de la que mostrar el historial.
 * @param {boolean} props.canComment - ¿Puede el usuario actual comentar?
 * @returns {JSX.Element} Bloque de historial y formulario de comentario.
 */
function IssueUpdatesLog({ issueId, canComment }) {
  // `useApi` antepone el contexto `{ signal }`: el envoltorio recoloca
  // los argumentos para que la función de la API reciba el id primero.
  const fetchUpdates = useCallback(
    (options, id) => listIssueUpdates(id, options),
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
          <TerminalIcon size={16} />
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
                  <time className={styles.logTime} dateTime={update.created_at}>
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
          <SendIcon size={14} />
          Enviar
        </button>
      </form>
    </div>
  );
}

/**
 * Detalle de una incidencia (`/issues/:issueId`).
 *
 * Ficha con el mismo lenguaje visual que el maestro-detalles del
 * listado y el alta de la referencia: enlace de vuelta, cabecera
 * técnica (`ID INCIDENCIA #n` + prioridad + estado + compartir),
 * rejilla de metadatos, descripción, **traza de cinco etapas**,
 * evidencias, **bitácora de comunicaciones** y bandeja de acciones;
 * por debajo, el **historial** de hitos. La edición sigue siendo
 * inline (bandeja «Editar») con las mismas reglas que el backend:
 * presidente siempre, autor solo en `PENDING`.
 *
 * Un `403` de lectura o de escritura lo resuelve `OwnerGuard`
 * navegando a `/403`; el resto de errores siguen el patrón
 * (`AsyncState` con reintento).
 *
 * @returns {JSX.Element} Sección del detalle con un único `h1`.
 */
export default function IssueDetailView() {
  useDocumentTitle("Detalle de incidencia");

  const { issueId } = useParams();
  const { user, hasRole } = useAuth();
  const showToast = useUiStore((state) => state.showToast);

  const fetchIssue = useCallback((options, id) => getIssue(id, options), []);
  const { data, loading, error, execute } = useApi(fetchIssue, {
    immediate: false,
  });

  // La ruta manda: montaje y cambios de `:issueId` reconsultan.
  useEffect(() => {
    execute(issueId);
  }, [issueId, execute]);

  const issue = data?.issue ?? null;
  const isOwner =
    issue !== null &&
    user !== null &&
    Number(issue.id_user) === Number(user.id_user);
  // Mismas reglas que el backend: presidente siempre; autor solo en PENDING.
  const canEdit = Boolean(
    issue && (hasRole("PRESIDENT") || (isOwner && issue.status === "PENDING")),
  );
  const canComment = Boolean(issue && (hasRole("PRESIDENT") || isOwner));

  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState({
    title: "",
    description: "",
    category: "",
    priority: "MEDIUM",
  });
  const [fieldErrors, setFieldErrors] = useState({});
  const [saveError, setSaveError] = useState(null);
  const [saving, setSaving] = useState(false);
  const [statusChanging, setStatusChanging] = useState(false);
  const [statusError, setStatusError] = useState(null);

  // Un 403 (lectura, escritura o cambio de estado) sale a /403 vía OwnerGuard.
  const forbiddenError =
    [error, saveError, statusError].find(isForbidden) ?? null;

  /** Aviso de fallo del cambio de estado (el 403 ya se lleva OwnerGuard). */
  const statusAlert =
    statusError && !isForbidden(statusError)
      ? isApiError(statusError)
        ? statusError.message
        : "No se pudo actualizar el estado."
      : null;

  /** Rellena el formulario con la incidencia y entra en modo edición. */
  function startEdit() {
    if (!issue) return;
    setForm({
      title: issue.title,
      description: issue.description,
      category: issue.category ?? "",
      priority: issue.priority ?? "MEDIUM",
    });
    setFieldErrors({});
    setSaveError(null);
    setEditing(true);
  }

  /** Guarda los cambios y refresca la ficha con el servidor. */
  async function handleSave(event) {
    event.preventDefault();
    const errors = validateIssueForm(form);
    setFieldErrors(errors);
    setSaveError(null);
    if (Object.keys(errors).length > 0) return;

    setSaving(true);
    try {
      await updateIssue(issueId, {
        title: form.title.trim(),
        description: form.description.trim(),
        category: form.category || null,
        priority: form.priority,
      });
      setEditing(false);
      showToast({ message: "Incidencia actualizada", type: "success" });
      execute(issueId);
    } catch (err) {
      const message = isApiError(err)
        ? err.message
        : "No se pudo guardar los cambios.";
      setSaveError(err);
      const field = isApiError(err) ? err.details?.field : undefined;
      if (field === "title" || field === "description") {
        setFieldErrors((previous) => ({ ...previous, [field]: message }));
      }
    } finally {
      setSaving(false);
    }
  }

  /** Descarta la edición sin tocar el servidor. */
  function cancelEdit() {
    setEditing(false);
    setFieldErrors({});
    setSaveError(null);
  }

  /**
   * Cambia el estado con las transiciones válidas (`PRESIDENT`) y
   * refresca la ficha; el backend responde `409` si la transición
   * ya no cabe (carrera con otra gestión).
   */
  async function changeStatusTo(next) {
    setStatusError(null);
    setStatusChanging(true);
    try {
      await changeIssueStatus(issueId, next);
      showToast({
        message: `Estado actualizado: ${getIssueStatusLabel(next)}`,
        type: "success",
      });
      execute(issueId);
    } catch (err) {
      setStatusError(err);
    } finally {
      setStatusChanging(false);
    }
  }

  /** Selector de estado del presidente (cabecera o formulario). */
  function statusSelect(current, nextStates, id) {
    return (
      <Select
        id={id}
        aria-label="Estado"
        value={current.status}
        disabled={statusChanging}
        options={[
          {
            value: current.status,
            label: getIssueStatusLabel(current.status),
            disabled: true,
          },
          ...nextStates.map((value) => ({
            value,
            label: getIssueStatusLabel(value),
          })),
        ]}
        onChange={(event) => changeStatusTo(event.target.value)}
      />
    );
  }

  /** Copia el enlace actual de la ficha al portapapeles. */
  const copyLink = async () => {
    try {
      await navigator.clipboard?.writeText(window.location.href);
      showToast({ message: "Enlace de la ficha copiado", type: "success" });
    } catch {
      showToast({ message: "No se pudo copiar el enlace", type: "error" });
    }
  };

  return (
    <section className={styles.view} aria-labelledby="issue-detail-title">
      <header className={styles.header}>
        <Link className={styles.back} to="/issues">
          <ArrowLeftIcon size={16} />
          Volver a Incidencias
        </Link>
        <h1 id="issue-detail-title" className={styles.title}>
          Detalle de incidencia
        </h1>
        <p className={styles.lead}>
          Ficha técnica con metadatos, traza de estados y comunicaciones de
          la incidencia.
        </p>
      </header>

      <OwnerGuard error={forbiddenError}>
        <AsyncState
          loading={loading}
          error={error}
          data={data}
          onRetry={() => execute(issueId)}
          isEmpty={(payload) => !payload?.issue}
          empty={
            <EmptyState title="Incidencia no disponible">
              La incidencia solicitada no existe o fue eliminada.
            </EmptyState>
          }
        >
          {(payload) => {
            const current = payload.issue;
            const statusVariant = STATUS_VARIANTS[current.status] ?? "neutral";
            const nextStates = ISSUE_TRANSITIONS[current.status] ?? [];
            const canChangeStatus =
              hasRole("PRESIDENT") && nextStates.length > 0;
            const isPresident = hasRole("PRESIDENT");
            const saveAlert =
              saveError && !isForbidden(saveError)
                ? isApiError(saveError)
                  ? saveError.message
                  : "No se pudo guardar los cambios."
                : null;
            const statusAlertNode = statusAlert ? (
              <Alert variant="danger" role="alert">
                {statusAlert}
              </Alert>
            ) : null;
            // Estados finales: no hay transiciones posibles (el
            // backend respondería 409); se explica en lugar de
            // dejar un hueco sin explicación.
            const terminalHint =
              isPresident && nextStates.length === 0 ? (
                <p className={styles.statusHint}>
                  Estado final · sin transiciones disponibles
                </p>
              ) : null;
            const steps = buildSteps(current);

            return (
              <>
                {/* Ficha (mismo panel que el maestro-detalles) */}
                <div className={styles.panel}>
                  <div className={styles.techHead}>
                    <div className={styles.headText}>
                      <div className={styles.idRow}>
                        <span className={styles.idPrefix}>ID INCIDENCIA</span>
                        <span className={styles.idMono}>
                          #{current.id_issue}
                        </span>
                        <span className={styles.tier}>
                          {getPriorityLabel(current.priority)}
                        </span>
                      </div>
                      <h2 className={styles.dossierTitle}>{current.title}</h2>
                    </div>
                    <div className={styles.headActions}>
                      {!editing && canChangeStatus ? (
                        <span className={styles.statusField}>
                          <span className={styles.statusLabel}>Estado</span>
                          {statusSelect(current, nextStates, "status-head")}
                        </span>
                      ) : !editing && terminalHint ? (
                        terminalHint
                      ) : !editing ? (
                        <span className={styles.statusPill}>
                          {getIssueStatusLabel(current.status)}
                        </span>
                      ) : null}
                      <button
                        type="button"
                        className={styles.iconBtn}
                        title="Copiar enlace de la ficha"
                        onClick={copyLink}
                      >
                        <ShareIcon />
                      </button>
                    </div>
                  </div>

                  {!editing && statusAlertNode ? statusAlertNode : null}

                  {/* Rejilla de metadatos (referencia: cabecera técnica). */}
                  <dl className={styles.metaGrid}>
                    <div className={styles.metaTile}>
                      <dt className={styles.metaLabel}>Ubicación exacta</dt>
                      <dd className={styles.metaValue}>
                        {current.location || "Sin ubicación registrada"}
                      </dd>
                      <dd className={styles.metaSub}>
                        {getIssueCategoryLabel(current.category) ??
                          "Sin categoría"}
                      </dd>
                    </div>
                    <div className={styles.metaTile}>
                      <dt className={styles.metaLabel}>Reportado por</dt>
                      <dd className={styles.metaValue}>
                        {isOwner ? "Tú" : `Vecino #${current.id_user}`}
                      </dd>
                      <dd className={styles.metaSub}>
                        Alta {formatDateTime(current.created_at)}
                      </dd>
                    </div>
                    <div className={styles.metaTile}>
                      <dt className={styles.metaLabel}>Proveedor asignado</dt>
                      <dd className={styles.metaValue}>
                        {current.assigned_technician || "Sin asignar"}
                      </dd>
                      <dd className={styles.metaSub}>
                        Prioridad {getPriorityLabel(current.priority)}
                      </dd>
                    </div>
                    <div className={styles.metaTile}>
                      <dt className={styles.metaLabel}>Tiempo est. resolución</dt>
                      <dd className={styles.metaValue}>
                        {current.resolved_at
                          ? formatDateTime(current.resolved_at)
                          : "Pendiente"}
                      </dd>
                      <dd className={styles.metaSub}>
                        {formatDateTime(current.updated_at)}
                      </dd>
                    </div>
                    <div className={styles.metaTile}>
                      <dt className={styles.metaLabel}>Creada</dt>
                      <dd className={styles.metaValue}>
                        {formatDateTime(current.created_at)}
                      </dd>
                      <dd className={styles.metaSub}>Autor #{current.id_user}</dd>
                    </div>
                  </dl>

                  {editing ? (
                    <form
                      className={styles.editForm}
                      noValidate
                      aria-busy={saving}
                      onSubmit={handleSave}
                    >
                      {saveAlert ? (
                        <Alert variant="danger" role="alert">
                          {saveAlert}
                        </Alert>
                      ) : null}

                      {/* Estado al alcance del formulario (solo
                          presidente; en modo vista vive en la cabecera). */}
                      {canChangeStatus ? (
                        <span className={styles.statusField}>
                          <span className={styles.statusLabel}>Estado</span>
                          {statusSelect(current, nextStates, "status-form")}
                        </span>
                      ) : (
                        terminalHint
                      )}
                      {statusAlertNode}

                      <div className={styles.formFields}>
                        <FormField
                          label="Título"
                          required
                          hint={`Máximo ${ISSUE_MAX_TITLE} caracteres.`}
                          error={fieldErrors.title}
                        >
                          {(field) => (
                            <Input
                              {...field}
                              name="title"
                              value={form.title}
                              maxLength={ISSUE_MAX_TITLE}
                              onChange={(event) =>
                                setForm((previous) => ({
                                  ...previous,
                                  title: event.target.value,
                                }))
                              }
                            />
                          )}
                        </FormField>

                        <FormField
                          label="Descripción"
                          required
                          hint={`Máximo ${ISSUE_MAX_DESCRIPTION} caracteres · llevas ${form.description.length}.`}
                          error={fieldErrors.description}
                        >
                          {(field) => (
                            <Textarea
                              {...field}
                              name="description"
                              rows={6}
                              value={form.description}
                              maxLength={ISSUE_MAX_DESCRIPTION}
                              onChange={(event) =>
                                setForm((previous) => ({
                                  ...previous,
                                  description: event.target.value,
                                }))
                              }
                            />
                          )}
                        </FormField>

                        <div className={styles.formRow}>
                          <FormField
                            label="Categoría"
                            error={fieldErrors.category}
                          >
                            {(field) => (
                              <Select
                                {...field}
                                name="category"
                                options={CATEGORY_OPTIONS}
                                value={form.category}
                                onChange={(event) =>
                                  setForm((previous) => ({
                                    ...previous,
                                    category: event.target.value,
                                  }))
                                }
                              />
                            )}
                          </FormField>

                          <FormField
                            label="Prioridad"
                            error={fieldErrors.priority}
                          >
                            {(field) => (
                              <Select
                                {...field}
                                name="priority"
                                options={PRIORITY_OPTIONS}
                                value={form.priority}
                                onChange={(event) =>
                                  setForm((previous) => ({
                                    ...previous,
                                    priority: event.target.value,
                                  }))
                                }
                              />
                            )}
                          </FormField>
                        </div>
                      </div>

                      <div className={styles.formActions}>
                        <Button
                          variant="secondary"
                          type="button"
                          disabled={saving}
                          onClick={cancelEdit}
                        >
                          Cancelar
                        </Button>
                        <Button
                          variant="primary"
                          type="submit"
                          disabled={saving}
                        >
                          {saving ? "Guardando…" : "Guardar"}
                        </Button>
                      </div>
                    </form>
                  ) : (
                    <>
                      {/* Descripción reportada */}
                      <div className={styles.block}>
                        <span className={styles.blockLabel}>
                          <FileIcon size={16} />
                          Descripción
                        </span>
                        <p className={styles.descriptionText}>
                          {current.description}
                        </p>
                      </div>

                      {/* Traza de estados */}
                      <div className={styles.stepper}>
                        <div className={styles.stepperHead}>
                          <span className={styles.blockLabel}>
                            <TimelineIcon size={16} />
                            Traza de la incidencia
                          </span>
                          <span className={styles.stepperNote}>
                            {getIssueStatusLabel(current.status)}
                          </span>
                        </div>
                        <ol className={styles.steps}>
                          {steps.map((step, index) => (
                            <li
                              key={`${step.label}-${index}`}
                              className={`${styles.step} ${
                                styles[`step--${step.state}`]
                              }`}
                            >
                              <span className={styles.stepDot}>
                                {step.state === "done" ? (
                                  <CheckIcon size={14} />
                                ) : step.state === "current" ||
                                  step.state === "stopped" ? (
                                  <RepairIcon size={14} />
                                ) : (
                                  <ClockIcon size={14} />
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
                          <PhotoIcon size={16} />
                          Evidencias fotográficas (0)
                        </span>
                        <p className={styles.mutedNote}>
                          Todavía no hay evidencias adjuntas a esta incidencia.
                        </p>
                      </div>

                      {/* Bitácora de comunicaciones */}
                      <IssueUpdatesLog
                        issueId={current.id_issue}
                        canComment={canComment}
                      />

                      {/* Bandeja de acciones (referencia: bottom tray). */}
                      <div className={styles.tray}>
                        <div className={styles.auth}>
                          <span className={styles.authLabel}>
                            Autorizaciones DOMU:
                          </span>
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
                            <Button
                              variant="secondary"
                              type="button"
                              onClick={startEdit}
                            >
                              Editar
                            </Button>
                          ) : null}
                          {isPresident && nextStates.includes("REJECTED") ? (
                            <Button
                              variant="secondary"
                              type="button"
                              disabled={statusChanging}
                              onClick={() => changeStatusTo("REJECTED")}
                            >
                              Desestimar
                            </Button>
                          ) : null}
                          {isPresident && nextStates.includes("RESOLVED") ? (
                            <Button
                              variant="success"
                              type="button"
                              disabled={statusChanging}
                              onClick={() => changeStatusTo("RESOLVED")}
                            >
                              Marcar resuelta
                            </Button>
                          ) : null}
                        </div>
                      </div>
                    </>
                  )}
                </div>

                {/* Hitos derivados de los timestamps (sin endpoint de eventos). */}
                <Card title="Historial">
                  <ul className={styles.history}>
                    <ListRow
                      title="Incidencia creada"
                      meta={formatDateTime(current.created_at)}
                      trailing={<Badge variant="neutral">Origen</Badge>}
                    />
                    {current.updated_at !== current.created_at ? (
                      <ListRow
                        title="Última actualización"
                        meta={formatDateTime(current.updated_at)}
                      />
                    ) : null}
                    {current.resolved_at ? (
                      <ListRow
                        title="Resuelta"
                        meta={formatDateTime(current.resolved_at)}
                        trailing={
                          <Badge variant="success" dot>
                            Resuelta
                          </Badge>
                        }
                      />
                    ) : (
                      <ListRow
                        title="Resolución pendiente"
                        meta="Sin resolver"
                        trailing={
                          <Badge variant={statusVariant}>
                            {getIssueStatusLabel(current.status)}
                          </Badge>
                        }
                      />
                    )}
                  </ul>
                </Card>
              </>
            );
          }}
        </AsyncState>
      </OwnerGuard>
    </section>
  );
}
