import { useCallback, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { createMeeting } from "../../../api/meetingsApi.js";
import { createVote } from "../../../api/votesApi.js";
import { isApiError } from "../../../api/client.js";
import ListIcon from "../../../assets/list.svg?react";
import Alert from "../../../components/ui/Alert.jsx";
import Button from "../../../components/ui/Button.jsx";
import EmptyState from "../../../components/ui/EmptyState.jsx";
import FormField from "../../../components/ui/FormField.jsx";
import Input from "../../../components/ui/Input.jsx";
import Textarea from "../../../components/ui/Textarea.jsx";
import { useApi } from "../../../hooks/useApi.jsx";
import { useDocumentTitle } from "../../../hooks/useDocumentTitle.jsx";
import {
  selectMembership,
  useCommunityStore,
} from "../../../stores/communityStore.js";
import { useUiStore } from "../../../stores/uiStore.js";
import { formatDate, formatTime, toUtcSchedule, todayIso } from "../../../utils/formatters.js";
import { validateMeetingForm, validateVoteWindow } from "../../../utils/validators.js";
import styles from "./MeetingCreateView.module.css";

/** Longitud máxima del textarea de orden del día (espejo del backend). */
const AGENDA_MAX_LENGTH = 65535;

/**
 * Formulario de convocatoria de una junta (`/meetings/new`).
 *
 * @returns {JSX.Element} Formulario con un único `h1`.
 */
export default function MeetingCreateView() {
  useDocumentTitle("Convocar junta");
  const membership = useCommunityStore(selectMembership);
  const communityId = membership?.id_community ?? null;
  const navigate = useNavigate();
  const showToast = useUiStore((state) => state.showToast);

  const [form, setForm] = useState({
    title: "",
    date: "",
    start_time: "",
    end_time: "",
    agenda: "",
  });
  const [fieldErrors, setFieldErrors] = useState({});

  /** Apartado opcional de votación (se crea después de la junta). */
  const [voteEnabled, setVoteEnabled] = useState(false);
  const [vote, setVote] = useState({
    title: "",
    description: "",
    opens_at: "",
    closes_at: "",
  });
  const [voteErrors, setVoteErrors] = useState({});
  /** Fallo al crear la votación tras haber convocado la junta. */
  const [voteError, setVoteError] = useState(null);
  /** Junta ya convocada: evita duplicarla si solo falta la votación. */
  const [createdMeetingId, setCreatedMeetingId] = useState(null);
  const [voteSubmitting, setVoteSubmitting] = useState(false);

  const fetchCreate = useCallback(
    (options, body) => createMeeting(communityId, body, options),
    [communityId],
  );
  const { execute, loading, error } = useApi(fetchCreate, {
    immediate: false,
  });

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

  /** Actualiza un campo de la votación opcional y limpia su error/fallo. */
  const setVoteField = (key, value) => {
    setVote((previous) => ({ ...previous, [key]: value }));
    setVoteErrors((previous) => {
      if (!previous[key]) return previous;
      const next = { ...previous };
      delete next[key];
      return next;
    });
    setVoteError(null);
  };

  async function handleSubmit(event) {
    event.preventDefault();
    if (loading || voteSubmitting) return;

    // 1) Campos de la junta.
    const errors = validateMeetingForm(form);
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) return;

    // 2) Apartado de votación (opcional): se valida ANTES de convocar, para no dejar una junta creada con la votación incompleta.
    if (voteEnabled) {
      const nextVoteErrors = validateVoteWindow(vote);
      setVoteErrors(nextVoteErrors);
      if (Object.keys(nextVoteErrors).length > 0) return;
    }

    // 3) Junta (solo si aún no se ha convocado: si la votación falló, aquí ya existe y no se reintenta el alta para no duplicarla).
    let meetingId = createdMeetingId;
    if (!meetingId) {
      // `communityId` viaja por cierre en `fetchCreate`: `execute` solo recibe el cuerpo (el contexto `{ signal }` lo prepende `useApi`). La hora del formulario es local: el backend compara en UTC.
      const startUtc = toUtcSchedule(form.date, form.start_time);
      const endUtc = toUtcSchedule(form.date, form.end_time);
      const result = await execute({
        date: startUtc.date,
        start_time: startUtc.time,
        end_time: endUtc.time,
        title: form.title.trim(),
        agenda: form.agenda.trim(),
      });
      if (!result) return; // `error` muestra el fallo del servidor.
      meetingId = result.meeting.id_meeting;
      setCreatedMeetingId(meetingId);
    }

    // 4) Votación asignada a la junta recién convocada.
    if (voteEnabled) {
      setVoteSubmitting(true);
      setVoteError(null);
      try {
        await createVote(meetingId, {
          title: vote.title.trim(),
          description: vote.description.trim() || null,
          // La marca local se envía como instante (`…Z`): el backend trabaja en UTC (mismo criterio que `VoteCreateView`).
          opens_at: new Date(vote.opens_at).toISOString(),
          closes_at: new Date(vote.closes_at).toISOString(),
        });
      } catch (err) {
        // La junta ya existe: solo se reintenta la votación (ver aviso en el apartado; el botón pasa a «Crear votación»).
        setVoteError(
          isApiError(err) ? err.message : "No se pudo crear la votación.",
        );
        return;
      } finally {
        setVoteSubmitting(false);
      }
      showToast({
        message: "Junta convocada con su votación",
        type: "success",
      });
      navigate("/meetings");
      return;
    }

    showToast({ message: "Junta convocada correctamente", type: "success" });
    navigate("/meetings");
  }

  // Errores del servidor: lista concreta de validación o mensaje genérico.
  const serverErrors =
    error?.code === "VALIDATION_ERROR" && Array.isArray(error?.details?.errors)
      ? error.details.errors
      : null;
  const requestError = error && !serverErrors ? error.message : null;

  // Resumen en vivo (tarjeta lateral): datos del propio formulario, con guiones mientras siguen vacíos.
  const summaryTitle = form.title.trim() || "Sin título";
  const summaryDate = formatDate(form.date) || "—";
  const summarySchedule =
    form.start_time && form.end_time
      ? `${formatTime(form.start_time)} – ${formatTime(form.end_time)}`
      : "—";

  if (!communityId) {
    return (
      <section className={styles.view}>
        <h1 className={styles.title}>Convocar junta</h1>
        <EmptyState title="Sin comunidad asignada">
          Tu cuenta no tiene una comunidad activa. Pide una invitación al
          presidente para convocar juntas.
        </EmptyState>
      </section>
    );
  }

  return (
    <section className={styles.view} aria-labelledby="meeting-create-title">
      <div>
        <Link className={styles["back-link"]} to="/meetings">
          ← Volver a Juntas
        </Link>
      </div>

      <header className={styles.header}>
        <p className={styles.kicker}>Gobernanza y participación</p>
        <h1 id="meeting-create-title" className={styles.title}>
          Convocar junta
        </h1>
        <p className={styles.lead}>
          Programa una nueva junta de la comunidad con su fecha, horario y
          orden del día.
        </p>
      </header>

      {requestError ? (
        <Alert variant="danger" title="No se pudo convocar la junta">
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
          {/* Título de la reunión (sección con label). */}
          <div className={styles.section}>
            <FormField
              label="Título de la junta"
              error={fieldErrors.title}
              required
            >
              {(field) => (
                <Input
                  {...field}
                  value={form.title}
                  maxLength={200}
                  placeholder="Ej: Junta General Ordinaria 2025"
                  onChange={(event) => setField("title", event.target.value)}
                />
              )}
            </FormField>
          </div>

          {/* Fecha y Horario (h2 + rejilla de3 columnas). */}
          <div className={styles.section}>
            <div className={styles["section-head"]}>
              <h2 className={styles["section-title"]}>Fecha y Horario</h2>
            </div>
            <div className={styles["date-grid"]}>
              <FormField label="Fecha" error={fieldErrors.date} required>
                {(field) => (
                  <Input
                    {...field}
                    type="date"
                    value={form.date}
                    min={todayIso()}
                    onChange={(event) => setField("date", event.target.value)}
                  />
                )}
              </FormField>
              <FormField
                label="Hora de inicio"
                error={fieldErrors.start_time}
                required
              >
                {(field) => (
                  <Input
                    {...field}
                    type="time"
                    value={form.start_time}
                    onChange={(event) =>
                      setField("start_time", event.target.value)
                    }
                  />
                )}
              </FormField>
              <FormField
                label="Hora de finalización"
                error={fieldErrors.end_time}
                required
              >
                {(field) => (
                  <Input
                    {...field}
                    type="time"
                    value={form.end_time}
                    onChange={(event) => setField("end_time", event.target.value)}
                  />
                )}
              </FormField>
            </div>
          </div>

          {/* Orden del Día (bloque con texto de ayuda). */}
          <div className={styles.section}>
            <FormField
              label="Orden del día"
              hint="Redacta los puntos que se tratarán durante la junta."
              error={fieldErrors.agenda}
            >
              {(field) => (
                <Textarea
                  {...field}
                  rows={7}
                  value={form.agenda}
                  maxLength={AGENDA_MAX_LENGTH}
                  placeholder={
                    "1. Lectura y aprobación del acta anterior...\n2. Aprobación de cuentas anuales y presupuesto..."
                  }
                  onChange={(event) => setField("agenda", event.target.value)}
                />
              )}
            </FormField>
          </div>

          {/* Votación opcional (bloque con conmutador; se crea tras la junta). */}
          <div className={styles.section}>
            <div className={styles["section-head"]}>
              <h2 className={styles["section-title"]}>Votación (opcional)</h2>
              <label className={styles["vote-toggle"]}>
                <input
                  type="checkbox"
                  checked={voteEnabled}
                  onChange={(event) => {
                    setVoteEnabled(event.target.checked);
                    setVoteErrors({});
                    setVoteError(null);
                  }}
                />
                <span>Generar una votación con esta junta</span>
              </label>
            </div>
            {voteEnabled ? (
              <>
                {voteError ? (
                  <Alert
                    variant="danger"
                    title="La junta se ha convocado, pero no la votación"
                  >
                    {voteError}
                    <p className={styles["vote-hint"]}>
                      La junta ya existe: vuelve a pulsar el botón para
                      reintentar solo la votación, o créala más adelante desde
                      «Nueva votación».
                    </p>
                  </Alert>
                ) : null}
                <div className={styles["vote-grid"]}>
                  <FormField
                    label="Título de la votación"
                    error={voteErrors.title}
                    required
                  >
                    {(field) => (
                      <Input
                        {...field}
                        value={vote.title}
                        maxLength={200}
                        placeholder="Ej: Aprobación del presupuesto"
                        onChange={(event) =>
                          setVoteField("title", event.target.value)
                        }
                      />
                    )}
                  </FormField>
                  <FormField
                    label="Descripción"
                    hint="Opcional: contexto para la vecindad."
                  >
                    {(field) => (
                      <Textarea
                        {...field}
                        rows={3}
                        value={vote.description}
                        maxLength={AGENDA_MAX_LENGTH}
                        placeholder="Detalle qué se vota y por qué…"
                        onChange={(event) =>
                          setVoteField("description", event.target.value)
                        }
                      />
                    )}
                  </FormField>
                  <FormField
                    label="Fecha y hora de apertura"
                    error={voteErrors.opens_at}
                    required
                  >
                    {(field) => (
                      <Input
                        {...field}
                        type="datetime-local"
                        value={vote.opens_at}
                        onChange={(event) =>
                          setVoteField("opens_at", event.target.value)
                        }
                      />
                    )}
                  </FormField>
                  <FormField
                    label="Fecha y hora de cierre"
                    error={voteErrors.closes_at}
                    required
                  >
                    {(field) => (
                      <Input
                        {...field}
                        type="datetime-local"
                        value={vote.closes_at}
                        onChange={(event) =>
                          setVoteField("closes_at", event.target.value)
                        }
                      />
                    )}
                  </FormField>
                </div>
              </>
            ) : (
              <p className={styles["vote-hint"]}>
                Puedes añadir una votación vinculada a esta junta: se creará
                justo después de convocarla. Si la dejas sin marcar, podrás
                crearla más tarde desde «Nueva votación».
              </p>
            )}
          </div>

                        {/* Pie de acciones (fondo slate, botones a la derecha: Cancelar outline + publicación azul). */}
          <div className={styles["form-footer"]}>
            <Button variant="secondary" onClick={() => navigate("/meetings")}>
              Cancelar
            </Button>
            <Button type="submit" disabled={loading || voteSubmitting}>
              {loading
                ? "Convocando…"
                : voteSubmitting
                  ? "Creando votación…"
                  : createdMeetingId
                    ? "Crear votación"
                    : "Convocar junta"}
            </Button>
          </div>
        </form>

                    {/* Resumen de la convocatoria (tarjeta lateral con datos en vivo del formulario). */}
        <aside
          className={styles.summary}
          aria-labelledby="meeting-summary-title"
        >
          <div className={styles["summary-head"]}>
            <span className={styles["summary-icon"]} aria-hidden="true">
              <ListIcon />
            </span>
            <h2 id="meeting-summary-title" className={styles["summary-title"]}>
              Resumen de la convocatoria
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
            <div className={styles["summary-grid"]}>
              <div className={styles["summary-box"]}>
                <span className={styles["summary-label"]}>Fecha</span>
                <span
                  className={`${styles["summary-value"]} ${
                    form.date ? "" : styles["summary-value--empty"]
                  }`}
                >
                  {summaryDate}
                </span>
              </div>
              <div className={styles["summary-box"]}>
                <span className={styles["summary-label"]}>Horario</span>
                <span
                  className={`${styles["summary-value"]} ${
                    form.start_time && form.end_time
                      ? ""
                      : styles["summary-value--empty"]
                  }`}
                >
                  {summarySchedule}
                </span>
              </div>
            </div>
                            {/* Estado local del formulario: la junta todavía no se ha creado en el backend (tras publicar, será «Programada»). */}
            <div className={styles["summary-state"]}>
              <span className={styles["summary-state-label"]}>Estado</span>
              <span className={styles["summary-badge"]}>Borrador</span>
            </div>
          </div>
        </aside>
      </div>
    </section>
  );
}
