import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { getMeeting } from "../../../api/meetingsApi.js";
import { getVote, updateVote } from "../../../api/votesApi.js";
import VoteIcon from "../../../assets/vote.svg?react";
import AsyncState from "../../../components/states/AsyncState.jsx";
import Alert from "../../../components/ui/Alert.jsx";
import Badge from "../../../components/ui/Badge.jsx";
import Button from "../../../components/ui/Button.jsx";
import EmptyState from "../../../components/ui/EmptyState.jsx";
import FormField from "../../../components/ui/FormField.jsx";
import Input from "../../../components/ui/Input.jsx";
import Textarea from "../../../components/ui/Textarea.jsx";
import { useApi } from "../../../hooks/useApi.jsx";
import { useDocumentTitle } from "../../../hooks/useDocumentTitle.jsx";
import { useUiStore } from "../../../stores/uiStore.js";
import {
  formatDate,
  getVoteStatusLabel,
  toLocalStamp,
} from "../../../utils/formatters.js";
import { validateVoteEditForm } from "../../../utils/validators.js";
import styles from "./VoteEditView.module.css";

/** Longitud máxima del título (espejo del backend). */
const VOTE_TITLE_MAX = 200;

/** Longitud máxima de la descripción (espejo del backend). */
const VOTE_DESCRIPTION_MAX = 65535;

/** Variantes de color del `Badge` por estado (espejo del detalle). */
const STATUS_VARIANTS = Object.freeze({
  DRAFT: "neutral",
  OPEN: "info",
  CLOSED: "success",
});

/**
 * Marca UTC (`…Z`) a `datetime-local` local (`YYYY-MM-DDTHH:mm`).
 *
 * @param {string|null} [value] - Marca ISO del backend.
 * @returns {string} Valor para el input o `""`.
 */
function toLocalInput(value) {
  // La marca llega en UTC: se revierte a hora local para el input.
  const stamp = toLocalStamp(value);
  if (!stamp) return "";
  const [datePart, timePart] = stamp.split(" ");
  return `${datePart}T${timePart.slice(0, 5)}`;
}

/**
 * Marca `datetime-local` (`YYYY-MM-DDTHH:mm`) en `dd/mm/yyyy, HH:mm`
 *
 * @param {string} [value] - Valor del campo de fecha y hora.
 * @returns {string} Fecha legible o `—`.
 */
function formatLocalDateTime(value) {
  if (!value) return "—";
  const [datePart, timePart] = value.split("T");
  if (!datePart || !timePart) return value;
  const [year, month, day] = datePart.split("-");
  if (!year || !month || !day) return value;
  return `${day}/${month}/${year}, ${timePart}`;
}

/**
 * Formulario de edición de una votación
 *
 * @returns {JSX.Element} Detalle de edición con un único `h1`.
 */
export default function VoteEditView() {
  const { meetingId, voteId } = useParams();
  useDocumentTitle("Editar votación");

  const fetchVote = useCallback(
    (options) => getVote(voteId, options),
    [voteId],
  );
  const detail = useApi(fetchVote, { immediate: false });
  const { execute: executeVote } = detail;

  // Junta asociada: solo para el resumen (título + fecha).
  const fetchMeeting = useCallback(
    (options) => getMeeting(meetingId, options),
    [meetingId],
  );
  const meetingQuery = useApi(fetchMeeting, { immediate: false });
  const { execute: executeMeeting } = meetingQuery;

  useEffect(() => {
    executeVote();
  }, [executeVote]);

  useEffect(() => {
    executeMeeting();
  }, [executeMeeting]);

  const meeting = meetingQuery.data?.meeting ?? null;
  const meetingLabel = meeting
    ? `${meeting.title} · ${formatDate(meeting.date)}`
    : `Junta #${meetingId}`;

  return (
    <section className={styles.view} aria-labelledby="vote-edit-title">
      {/* Vuelta al detalle ("← Volver a Detalles de Votación"). */}
      <div>
        <Link
          className={styles["back-link"]}
          to={`/meetings/${meetingId}/votes/${voteId}`}
        >
          ← Volver a Detalles de Votación
        </Link>
      </div>
      <header className={styles.header}>
        <p className={styles.kicker}>Gobernanza y participación</p>
        <h1 id="vote-edit-title" className={styles.title}>
          Editar Votación
        </h1>
      </header>
      <AsyncState
        loading={detail.loading}
        error={detail.error}
        data={detail.data}
        onRetry={detail.refetch}
      >
        {(payload) => {
          const current = payload.vote;
          // El servidor rechaza con409 fuera de DRAFT: la vista anticipa la regla en vez de ofrecer un formulario que fallaría al guardar.
          if (current.status !== "DRAFT") {
            return (
              <EmptyState title="Votación no editable">
                {`Esta votación está en estado «${getVoteStatusLabel(
                  current.status,
                )}»: solo se puede editar mientras está en borrador.`}
              </EmptyState>
            );
          }
          return (
            // `key` por votación: el formulario precarga su estado inicial en el `useState` lazy con cada payload nuevo.
            <EditVoteForm
              key={current.id_vote}
              vote={current}
              meetingId={meetingId}
              meetingLabel={meetingLabel}
            />
          );
        }}
      </AsyncState>
    </section>
  );
}

/**
 * Formulario propiamente dicho con precarga desde la votación.
 *
 * @param {Object} props
 * @param {object} props.vote - Votación cargada (siempre `DRAFT`).
 * @param {number|string} props.meetingId - Junta de la ruta (resumen).
 * @param {string} props.meetingLabel - Etiqueta de la junta para el resumen.
 * @returns {JSX.Element} Formulario + resumen lateral.
 */
function EditVoteForm({ vote, meetingId, meetingLabel }) {
  const navigate = useNavigate();
  const showToast = useUiStore((state) => state.showToast);

  const [form, setForm] = useState(() => ({
    title: vote.title ?? "",
    opens_at: toLocalInput(vote.opens_at),
    closes_at: toLocalInput(vote.closes_at),
    description: vote.description ?? "",
  }));
  const [fieldErrors, setFieldErrors] = useState({});

  const fetchUpdate = useCallback(
    (options, body) => updateVote(vote.id_vote, body, options),
    [vote.id_vote],
  );
  const update = useApi(fetchUpdate, { immediate: false });

  /** Actualiza un campo y limpia su error al editar. */
  const setField = (key, value) => {
    setForm((previous) => ({ ...previous, [key]: value }));
    setFieldErrors((previous) => {
      if (!previous[key]) return previous;
      const next = { ...previous };
      delete next[key];
      return next;
    });
  };

  async function handleSubmit(event) {
    event.preventDefault();
    if (update.loading) return;
    const errors = validateVoteEditForm(form);
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) return;
    const result = await update.execute({
      title: form.title.trim(),
      description: form.description.trim() || null,
      // Marca local como instante (`…Z`); `null` vacía la ventana (el backend lo admite y lo guarda como NULL).
      opens_at: form.opens_at ? new Date(form.opens_at).toISOString() : null,
      closes_at: form.closes_at ? new Date(form.closes_at).toISOString() : null,
    });
    if (result) {
      showToast({ message: "Cambios guardados en la votación", type: "success" });
      navigate(`/meetings/${meetingId}/votes/${vote.id_vote}`);
    }
  }

  // Errores del servidor: lista concreta de validación o mensaje genérico.
  const serverErrors =
    update.error?.code === "VALIDATION_ERROR" &&
    Array.isArray(update.error?.details?.errors)
      ? update.error.details.errors
      : null;
  const requestError = update.error && !serverErrors ? update.error.message : null;

  // Resumen en vivo (tarjeta lateral con datos del form).
  const summaryTitle = form.title.trim() || "Sin título";
  const summaryOpens = formatLocalDateTime(form.opens_at);
  const summaryCloses = formatLocalDateTime(form.closes_at);

  return (
    <>
      {requestError ? (
        <Alert variant="danger" title="No se pudieron guardar los cambios">
          {requestError}
        </Alert>
      ) : null}
      {serverErrors ? (
        <Alert variant="danger" title="Revisa el formulario">
          <ul className={styles.errors}>
            {serverErrors.map((message) => (
              <li key={message}>{message}</li>
            ))}
          </ul>
        </Alert>
      ) : null}
      {/* Rejilla (xl: 8 + 4): formulario + resumen. */}
      <div className={styles.grid}>
        <form className={styles["form-card"]} onSubmit={handleSubmit} noValidate>
          {/* Título (campo con valor precargado). */}
          <div className={styles.section}>
            <FormField label="Título" error={fieldErrors.title} required>
              {(field) => (
                <Input
                  {...field}
                  value={form.title}
                  maxLength={VOTE_TITLE_MAX}
                  placeholder="Ej: Aprobación de instalación fotovoltaica comunitaria"
                  onChange={(event) => setField("title", event.target.value)}
                />
              )}
            </FormField>
          </div>
          {/* Junta asignada: no editable (PATCH sin id_meeting). */}
          <div className={styles.section}>
            <div className={styles["readonly-field"]}>
              <span className={styles["readonly-label"]}>
                Junta asignada
              </span>
              <span className={styles["readonly-value"]}>
                {meetingLabel}
              </span>
            </div>
          </div>
          {/* Ventana de votación (apertura/cierre en par). */}
          <div className={styles.section}>
            <div className={styles["section-head"]}>
              <h2 className={styles["section-title"]}>Ventana de votación</h2>
            </div>
            <div className={styles["date-grid"]}>
              <FormField
                label="Fecha y hora de apertura"
                error={fieldErrors.opens_at}
              >
                {(field) => (
                  <Input
                    {...field}
                    type="datetime-local"
                    value={form.opens_at}
                    onChange={(event) => setField("opens_at", event.target.value)}
                  />
                )}
              </FormField>
              <FormField
                label="Fecha y hora de cierre"
                error={fieldErrors.closes_at}
              >
                {(field) => (
                  <Input
                    {...field}
                    type="datetime-local"
                    value={form.closes_at}
                    onChange={(event) => setField("closes_at", event.target.value)}
                  />
                )}
              </FormField>
            </div>
          </div>
          {/* Descripción (textarea con texto precargado). */}
          <div className={styles.section}>
            <FormField
              label="Descripción"
              hint="Alcance de la propuesta, antecedentes y términos del acuerdo."
              error={fieldErrors.description}
            >
              {(field) => (
                <Textarea
                  {...field}
                  rows={6}
                  value={form.description}
                  maxLength={VOTE_DESCRIPTION_MAX}
                  placeholder="Detalle el alcance de la propuesta, antecedentes y términos del acuerdo que se somete a votación..."
                  onChange={(event) =>
                    setField("description", event.target.value)
                  }
                />
              )}
            </FormField>
          </div>
          {/* Pie de acciones (Cancelar outline + guardar azul). */}
          <div className={styles["form-footer"]}>
            <Button
              variant="secondary"
              onClick={() => navigate(`/meetings/${meetingId}/votes/${vote.id_vote}`)}
            >
              Cancelar
            </Button>
            <Button type="submit" disabled={update.loading}>
              {update.loading ? "Guardando…" : "Guardar cambios"}
            </Button>
          </div>
        </form>
                    {/* Resumen de la votación (tarjeta lateral con datos en vivo y estado actual real). */}
        <aside
          className={styles.summary}
          aria-labelledby="vote-summary-title"
        >
          <div className={styles["summary-head"]}>
            <span className={styles["summary-icon"]} aria-hidden="true">
              <VoteIcon />
            </span>
            <h2 id="vote-summary-title" className={styles["summary-title"]}>
              Resumen de la votación
            </h2>
          </div>
          <div className={styles["summary-stack"]}>
            <div className={styles["summary-box"]}>
              <span className={styles["summary-label"]}>Título</span>
              <span
                className={`${styles["summary-value"]} ${
                  form.title.trim() ? "" : styles["summary-value--empty"]
                }`}
              >
                {summaryTitle}
              </span>
            </div>
            <div className={styles["summary-box"]}>
              <span className={styles["summary-label"]}>Junta asignada</span>
              <span className={styles["summary-value"]}>{meetingLabel}</span>
            </div>
            <div className={styles["summary-grid"]}>
              <div className={styles["summary-box"]}>
                <span className={styles["summary-label"]}>Apertura</span>
                <span
                  className={`${styles["summary-value"]} ${
                    form.opens_at ? "" : styles["summary-value--empty"]
                  }`}
                >
                  {summaryOpens}
                </span>
              </div>
              <div className={styles["summary-box"]}>
                <span className={styles["summary-label"]}>Cierre</span>
                <span
                  className={`${styles["summary-value"]} ${
                    form.closes_at ? "" : styles["summary-value--empty"]
                  }`}
                >
                  {summaryCloses}
                </span>
              </div>
            </div>
            {/* Estado real de la votación («Estado actual»). */}
            <div className={styles["summary-state"]}>
              <span className={styles["summary-state-label"]}>
                Estado actual
              </span>
              <Badge variant={STATUS_VARIANTS[vote.status] ?? "neutral"}>
                {getVoteStatusLabel(vote.status)}
              </Badge>
            </div>
          </div>
        </aside>
      </div>
    </>
  );
}
