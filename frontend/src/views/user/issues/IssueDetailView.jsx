import { useCallback, useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { isApiError } from "../../../api/client.js";
import { getIssue, changeIssueStatus, updateIssue } from "../../../api/issuesApi.js";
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

/** Variante del `Badge` por prioridad (urgente en rojo, media en gris). */
const PRIORITY_VARIANTS = Object.freeze({
  LOW: "neutral",
  MEDIUM: "neutral",
  HIGH: "warning",
  URGENT: "danger",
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

/**
 * Detalle de una incidencia (`/issues/:issueId`).
 *
 * Ficha al estilo del dossier de la referencia: cabecera con el id en
 * mono y las insignias de estado/prioridad/categoría, rejilla de
 * metadatos (creada, actualizada, resolución, categoría), descripción
 * y un **historial** con los hitos de la incidencia. La API no expone
 * un registro de eventos: los hitos se derivan de los propios
 * timestamps (`created_at`, `updated_at`, `resolved_at`).
 *
 * **Edición inline** (bandeja de acciones de la ficha): el botón
 * «Editar» solo aparece para el autor mientras la incidencia está
 * `PENDING` o para `PRESIDENT` en cualquier estado — las mismas reglas
 * que el backend—. Un `403` de lectura o de escritura lo resuelve
 * `OwnerGuard` navegando a `/403`; el resto de errores siguen el
 * patrón (`AsyncState` con reintento).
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
  async function handleStatusChange(event) {
    const next = event.target.value;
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

  return (
    <section className={styles.view} aria-labelledby="issue-detail-title">
      <header className={styles.header}>
        <div className={styles.headerTop}>
          <p className={styles.eyebrow}>Incidencias</p>
          <Link className={styles.back} to="/issues">
            Volver al listado
          </Link>
        </div>
        <h1 id="issue-detail-title" className={styles.title}>
          Detalle de incidencia
        </h1>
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
            const saveAlert =
              saveError && !isForbidden(saveError)
                ? isApiError(saveError)
                  ? saveError.message
                  : "No se pudo guardar los cambios."
                : null;
            // El control de estado del presidente se pinta en la
            // cabecera al ver y DENTRO del formulario al editar, para
            // que quien gestiona lo tenga al alcance donde está mirando.
            const statusField = canChangeStatus ? (
              <label className={styles.statusField}>
                <span className={styles.statusLabel}>Estado</span>
                <Select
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
                  onChange={handleStatusChange}
                />
              </label>
            ) : null;
            const statusAlertNode = statusAlert ? (
              <Alert variant="danger" role="alert">
                {statusAlert}
              </Alert>
            ) : null;
            // Estados finales: no hay transiciones posibles (el
            // backend respondería 409); se explica en lugar de
            // dejar un hueco sin explicación.
            const terminalHint =
              hasRole("PRESIDENT") && nextStates.length === 0 ? (
                <p className={styles.statusHint}>
                  Estado final · sin transiciones disponibles
                </p>
              ) : null;
            return (
              <>
                <Card>
                  <div className={styles.dossierTop}>
                    <div className={styles.dossierHead}>
                      <div className={styles.idRow}>
                        <span className={styles.idMono}>#{current.id_issue}</span>
                        <Badge variant={statusVariant} dot>
                          {getIssueStatusLabel(current.status)}
                        </Badge>
                        <Badge
                          variant={PRIORITY_VARIANTS[current.priority] ?? "neutral"}
                        >
                          {getPriorityLabel(current.priority)}
                        </Badge>
                        {current.category ? (
                          <Badge variant="neutral">
                            {getIssueCategoryLabel(current.category)}
                          </Badge>
                        ) : null}
                      </div>
                      <h2 className={styles.issueTitle}>{current.title}</h2>
                    </div>

                    {/* Control/aviso de estado en modo vista (solo
                        presidente; al editar pasa al formulario). */}
                    {!editing && statusField ? (
                      <div className={styles.statusControl}>
                        {statusField}
                        {statusAlertNode}
                      </div>
                    ) : !editing && terminalHint ? (
                      <div className={styles.statusControl}>{terminalHint}</div>
                    ) : null}
                  </div>

                  {/* Rejilla de metadatos (referencia: cabecera técnica). */}
                  <dl className={styles.metaGrid}>
                    <div className={styles.metaTile}>
                      <dt className={styles.metaLabel}>Creada</dt>
                      <dd className={styles.metaValue}>
                        {formatDateTime(current.created_at)}
                      </dd>
                      <dd className={styles.metaSub}>Autor #{current.id_user}</dd>
                    </div>
                    <div className={styles.metaTile}>
                      <dt className={styles.metaLabel}>Actualizada</dt>
                      <dd className={styles.metaValue}>
                        {formatDateTime(current.updated_at)}
                      </dd>
                    </div>
                    <div className={styles.metaTile}>
                      <dt className={styles.metaLabel}>Resolución</dt>
                      <dd className={styles.metaValue}>
                        {current.resolved_at
                          ? formatDateTime(current.resolved_at)
                          : "Sin resolver"}
                      </dd>
                    </div>
                    <div className={styles.metaTile}>
                      <dt className={styles.metaLabel}>Categoría</dt>
                      <dd className={styles.metaValue}>
                        {getIssueCategoryLabel(current.category) ??
                          "Sin categoría"}
                      </dd>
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
                      {statusField ? (
                        <>
                          {statusField}
                          {statusAlertNode}
                        </>
                      ) : (
                        terminalHint
                      )}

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
                      <div className={styles.description}>
                        <h3 className={styles.sectionTitle}>Descripción</h3>
                        <p className={styles.descriptionText}>
                          {current.description}
                        </p>
                      </div>

                      {/* Bandeja de acciones (referencia: bottom tray). */}
                      {canEdit ? (
                        <div className={styles.tray}>
                          <Button
                            variant="secondary"
                            type="button"
                            onClick={startEdit}
                          >
                            Editar
                          </Button>
                        </div>
                      ) : null}
                    </>
                  )}
                </Card>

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
