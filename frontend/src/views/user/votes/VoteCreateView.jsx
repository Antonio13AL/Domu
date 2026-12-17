import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { getMeetings } from "../../../api/meetingsApi.js";
import { createVote } from "../../../api/votesApi.js";
import VoteIcon from "../../../assets/vote.svg?react";
import Alert from "../../../components/ui/Alert.jsx";
import Button from "../../../components/ui/Button.jsx";
import EmptyState from "../../../components/ui/EmptyState.jsx";
import FormField from "../../../components/ui/FormField.jsx";
import Input from "../../../components/ui/Input.jsx";
import Select from "../../../components/ui/Select.jsx";
import Textarea from "../../../components/ui/Textarea.jsx";
import { useApi } from "../../../hooks/useApi.jsx";
import { useDocumentTitle } from "../../../hooks/useDocumentTitle.jsx";
import {
  selectMembership,
  useCommunityStore,
} from "../../../stores/communityStore.js";
import { useUiStore } from "../../../stores/uiStore.js";
import { formatDate } from "../../../utils/formatters.js";
import { validateVoteForm } from "../../../utils/validators.js";
import styles from "./VoteCreateView.module.css";

/** Longitud máxima del título (espejo del backend). */
const VOTE_TITLE_MAX = 200;

/** Longitud máxima de la descripción (espejo del backend). */
const VOTE_DESCRIPTION_MAX = 65535;

/**
 * Estados de junta que admiten votaciones (espejo del backend).
 */
const ACTIVE_MEETING_STATES = Object.freeze(["SCHEDULED", "IN_PROGRESS"]);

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
 * Formulario de alta de una votación (`/votes/new`).
 *
 * @returns {JSX.Element} Formulario con un único `h1`.
 */
export default function VoteCreateView() {
  useDocumentTitle("Nueva votación");
  const membership = useCommunityStore(selectMembership);
  const communityId = membership?.id_community ?? null;
  const navigate = useNavigate();
  const showToast = useUiStore((state) => state.showToast);

  const [form, setForm] = useState({
    title: "",
    meetingId: "",
    opens_at: "",
    closes_at: "",
    description: "",
  });
  const [fieldErrors, setFieldErrors] = useState({});

  // Juntas de la comunidad: el desplegable solo ofrece las activas.
  const fetchMeetings = useCallback(
    (options) =>
      getMeetings(
        communityId,
        { page: 1, limit: 50, sort: "date", order: "asc" },
        options,
      ),
    [communityId],
  );
  const meetings = useApi(fetchMeetings, { immediate: false });
  const { execute: executeMeetings } = meetings;

  const fetchCreate = useCallback(
    (options, meetingId, payload) => createVote(meetingId, payload, options),
    [],
  );
  const create = useApi(fetchCreate, { immediate: false });

  useEffect(() => {
    if (!communityId) return;
    executeMeetings();
  }, [communityId, executeMeetings]);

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
    if (create.loading) return;
    const errors = validateVoteForm(form);
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) return;
    // `meetingId` viaja como argumento: `execute` recibe el contexto `{ signal }` de `useApi` y después los dos argumentos reales.
    const result = await create.execute(form.meetingId, {
      title: form.title.trim(),
      description: form.description.trim() || null,
      // La marca local se envía como instante (`…Z`): el backend trabaja en UTC y `normalizeDateTime` convierte con zona.
      opens_at: new Date(form.opens_at).toISOString(),
      closes_at: new Date(form.closes_at).toISOString(),
    });
    if (result) {
      showToast({ message: "Votación creada correctamente", type: "success" });
      navigate(`/meetings/${form.meetingId}/votes/${result.vote.id_vote}`);
    }
  }

  // Errores del servidor: lista concreta de validación o mensaje genérico.
  const serverErrors =
    create.error?.code === "VALIDATION_ERROR" &&
    Array.isArray(create.error?.details?.errors)
      ? create.error.details.errors
      : null;
  const requestError =
    create.error && !serverErrors ? create.error.message : null;

  const activeMeetings = (meetings.data?.meetings ?? []).filter((meeting) =>
    ACTIVE_MEETING_STATES.includes(meeting.state),
  );
  const selectedMeeting =
    activeMeetings.find(
      (meeting) => String(meeting.id_meeting) === form.meetingId,
    ) ?? null;

  // Resumen en vivo (tarjeta lateral): datos del propio formulario, con guiones mientras siguen vacíos.
  const summaryTitle = form.title.trim() || "Sin título";
  const summaryMeeting = selectedMeeting
    ? selectedMeeting.title
    : "Sin junta asignada";
  const summaryOpens = formatLocalDateTime(form.opens_at);
  const summaryCloses = formatLocalDateTime(form.closes_at);

  if (!communityId) {
    return (
      <section className={styles.view}>
        <h1 className={styles.title}>Nueva votación</h1>
        <EmptyState title="Sin comunidad asignada">
          Tu cuenta no tiene una comunidad activa. Pide una invitación al
          presidente para crear votaciones.
        </EmptyState>
      </section>
    );
  }

  // Sin juntas activas no hay dónde vincular la votación (misma regla que el servidor:409 fuera de SCHEDULED/IN_PROGRESS).
  if (!meetings.loading && !meetings.error && activeMeetings.length === 0) {
    return (
      <section className={styles.view} aria-labelledby="vote-create-title">
        <div>
          <Link className={styles["back-link"]} to="/votes">
            ← Volver a Votaciones
          </Link>
        </div>
        <header className={styles.header}>
          <p className={styles.kicker}>Gobernanza y participación</p>
          <h1 id="vote-create-title" className={styles.title}>
            Nueva votación
          </h1>
        </header>
        <EmptyState title="Sin juntas activas">
          Solo se pueden crear votaciones sobre juntas programadas o en
          curso. Convoca una junta y vuelve a intentarlo.
        </EmptyState>
        <div>
          <Link className={styles["back-link"]} to="/meetings/new">
            → Convocar junta
          </Link>
        </div>
      </section>
    );
  }

  return (
    <section className={styles.view} aria-labelledby="vote-create-title">
      {/* Vuelta al listado ("← Volver a Votaciones"). */}
      <div>
        <Link className={styles["back-link"]} to="/votes">
          ← Volver a Votaciones
        </Link>
      </div>
      <header className={styles.header}>
        <p className={styles.kicker}>Gobernanza y participación</p>
        <h1 id="vote-create-title" className={styles.title}>
          Nueva votación
        </h1>
        <p className={styles.lead}>
          Define la propuesta, la junta que la respalda y la ventana de
          votación de la comunidad.
        </p>
      </header>
      {requestError ? (
        <Alert variant="danger" title="No se pudo crear la votación">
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
      {meetings.error ? (
        <Alert variant="danger" title="No se pudieron cargar las juntas">
          {meetings.error.message}
        </Alert>
      ) : null}
      {/* Rejilla (xl: 8 + 4): formulario + resumen. */}
      <div className={styles.grid}>
        <form className={styles["form-card"]} onSubmit={handleSubmit} noValidate>
          {/* Título (campo con label). */}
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
          {/* Junta asignada (select; aquí solo activas). */}
          <div className={styles.section}>
            <FormField
              label="Junta asignada"
              hint="Solo se admiten juntas programadas o en curso."
              error={fieldErrors.meetingId}
              required
            >
              {(field) => (
                <Select
                  {...field}
                  value={form.meetingId}
                  disabled={meetings.loading}
                  options={[
                    {
                      value: "",
                      label: meetings.loading
                        ? "Cargando juntas…"
                        : "Selecciona una junta activa…",
                    },
                    ...activeMeetings.map((meeting) => ({
                      value: String(meeting.id_meeting),
                      label: `${meeting.title} · ${formatDate(meeting.date)}`,
                    })),
                  ]}
                  onChange={(event) => setField("meetingId", event.target.value)}
                />
              )}
            </FormField>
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
                required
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
                required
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
          {/* Descripción (textarea con placeholder). */}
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
          {/* Pie de acciones (Cancelar outline + creación azul). */}
          <div className={styles["form-footer"]}>
            <Button variant="secondary" onClick={() => navigate("/votes")}>
              Cancelar
            </Button>
            <Button type="submit" disabled={create.loading}>
              {create.loading ? "Creando…" : "Crear votación"}
            </Button>
          </div>
        </form>
                    {/* Resumen de la votación (tarjeta lateral con datos en vivo del formulario). */}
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
              <span
                className={`${styles["summary-value"]} ${
                  selectedMeeting ? "" : styles["summary-value--empty"]
                }`}
              >
                {summaryMeeting}
              </span>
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
            {/* Estado real del alta: el backend la crea en DRAFT. */}
            <div className={styles["summary-state"]}>
              <span className={styles["summary-state-label"]}>
                Estado inicial
              </span>
              <span className={styles["summary-badge"]}>Borrador</span>
            </div>
          </div>
        </aside>
      </div>
    </section>
  );
}
