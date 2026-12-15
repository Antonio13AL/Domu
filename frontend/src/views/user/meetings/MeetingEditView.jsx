import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import {
  changeMeetingStatus,
  getAttendance,
  getMeeting,
  updateMeeting,
} from "../../../api/meetingsApi.js";
import { getVotes } from "../../../api/votesApi.js";
import CalendarIcon from "../../../assets/calendar.svg?react";
import GroupsIcon from "../../../assets/groups.svg?react";
import ListIcon from "../../../assets/list.svg?react";
import VoteIcon from "../../../assets/vote.svg?react";
import AsyncState from "../../../components/states/AsyncState.jsx";
import Alert from "../../../components/ui/Alert.jsx";
import Button from "../../../components/ui/Button.jsx";
import FormField from "../../../components/ui/FormField.jsx";
import Input from "../../../components/ui/Input.jsx";
import Select from "../../../components/ui/Select.jsx";
import Textarea from "../../../components/ui/Textarea.jsx";
import { useApi } from "../../../hooks/useApi.jsx";
import { useAuth } from "../../../hooks/useAuth.jsx";
import { useDocumentTitle } from "../../../hooks/useDocumentTitle.jsx";
import { useUiStore } from "../../../stores/uiStore.js";
import {
  formatTime,
  getAttendanceStatusLabel,
  getMeetingStateLabel,
  getVoteStatusLabel,
} from "../../../utils/formatters.js";
import { ROLES } from "../../../utils/permissions.js";
import { validateMeetingForm } from "../../../utils/validators.js";
import styles from "./MeetingEditView.module.css";

/** Longitud máxima del textarea de orden del día (espejo del backend). */
const AGENDA_MAX_LENGTH = 65535;

/** Tipos de reunión del backend (`meetings.type`). */
const MEETING_TYPES = Object.freeze([
  { value: "ORDINARY", label: "Ordinaria" },
  { value: "EXTRAORDINARY", label: "Extraordinaria" },
]);

/**
 * Transiciones de estado admitidas por `PATCH /meetings/:id/status`
 * (409 en el resto): `SCHEDULED → IN_PROGRESS | CANCELLED` e
 * `IN_PROGRESS → CLOSED | CANCELLED`. Los estados terminales no
 * ofrecen acciones.
 */
const STATE_TRANSITIONS = Object.freeze({
  SCHEDULED: [
    { value: "IN_PROGRESS", label: "Pasar a en curso" },
    { value: "CANCELLED", label: "Cancelar junta" },
  ],
  IN_PROGRESS: [
    { value: "CLOSED", label: "Cerrar junta" },
    { value: "CANCELLED", label: "Cancelar junta" },
  ],
});

/** Estados de asistencia → clase del badge de ficha. */
const ATTENDANCE_CLASS = Object.freeze({
  ATTENDING: "attending",
  NOT_ATTENDING: "not_attending",
});

/** Estados de votación → clase del badge de tarjeta. */
const VOTE_CLASS = Object.freeze({
  DRAFT: "draft",
  OPEN: "open",
  CLOSED: "closed",
});

/** Iniciales de un asistente para el avatar. */
function attendeeInitials(name, surname) {
  return `${(name ?? "").charAt(0)}${(surname ?? "").charAt(0)}`.toUpperCase() || "—";
}

/**
 * Edición de una junta (`/meetings/:meetingId/edit`).
 *
 * Ruta reservada a `PRESIDENT` por `AllowedRoles` en el árbol de
 * rutas. Réplica del mockup `examples/juntaseditar.html` con los
 * endpoints reales: los datos se cargan con `GET /meetings/:id` y
 * el formulario (`EditMeetingForm`) se monta con `key` para
 * precargar el estado inicial en el `useState` lazy (sin efectos
 * de precarga). Ver la documentación del formulario para el
 * mapeo de secciones.
 *
 * @returns {JSX.Element} Detalle de edición con un único `h1`.
 */
export default function MeetingEditView() {
  const { meetingId } = useParams();
  useDocumentTitle("Editar junta");

  const fetchMeeting = useCallback(
    (options) => getMeeting(meetingId, options),
    [meetingId],
  );
  const detail = useApi(fetchMeeting, { immediate: false });
  const { execute: executeDetail } = detail;

  useEffect(() => {
    executeDetail();
  }, [meetingId, executeDetail]);

  const meeting = detail.data?.meeting ?? null;

  return (
    <section className={styles.view} aria-labelledby="meeting-edit-title">
      {/* Vuelta al detalle (mockup: "← Volver a Detalles de Reunión"). */}
      <div>
        <Link className={styles["back-link"]} to={`/meetings/${meetingId}`}>
          ← Volver a Detalles de Reunión
        </Link>
      </div>

      <header className={styles.header}>
        <p className={styles.kicker}>Gobernanza y participación</p>
        <h1 id="meeting-edit-title" className={styles.title}>
          {meeting ? `Editar Reunión: ${meeting.title}` : "Editar Reunión: …"}
        </h1>
      </header>

      <AsyncState
        loading={detail.loading}
        error={detail.error}
        data={detail.data}
        onRetry={detail.refetch}
      >
        {(payload) => (
          // `key` por junta: el formulario precarga su estado inicial
          // en el `useState` lazy cada vez que llega un payload nuevo.
          <EditMeetingForm
            key={payload.meeting.id_meeting}
            meeting={payload.meeting}
          />
        )}
      </AsyncState>
    </section>
  );
}

/**
 * Formulario de edición propiamente dicho (secciones del mockup).
 *
 * Carga votaciones (`GET /votes/meetings/:id`, cualquier miembro)
 * y asistencia (`GET …/attendance`, presidentOnly — la ruta ya
 * exige presidencia). Guarda con `PATCH /meetings/:id` y, si se
 * eligió una transición, continúa con `PATCH /meetings/:id/status`.
 * Las secciones de votaciones y asistentes son de solo lectura:
 * la API no admite vincular/desvincular votaciones ni añadir o
 * cambiar la asistencia de otros (los botones/selects de esos
 * bloques del mockup se omiten).
 *
 * @param {Object} props
 * @param {object} props.meeting - Junta cargada por el padre.
 * @returns {JSX.Element} Formulario con las cuatro secciones.
 */
function EditMeetingForm({ meeting }) {
  const { meetingId } = useParams();
  const navigate = useNavigate();
  const { role } = useAuth();
  const showToast = useUiStore((state) => state.showToast);

  const [form, setForm] = useState(() => ({
    title: meeting.title ?? "",
    date: meeting.date ?? "",
    start_time: formatTime(meeting.start_time) ?? "",
    end_time: formatTime(meeting.end_time) ?? "",
    agenda: meeting.agenda ?? "",
    type: meeting.type ?? "ORDINARY",
  }));
  const [fieldErrors, setFieldErrors] = useState({});
  /** Transición pendiente elegida en el select ("" = sin cambio). */
  const [nextState, setNextState] = useState("");

  const fetchVotes = useCallback(
    (options) => getVotes(meetingId, { limit: 100 }, options),
    [meetingId],
  );
  const votes = useApi(fetchVotes, { immediate: false });
  const { execute: executeVotes } = votes;

  const fetchAttendance = useCallback(
    (options) => getAttendance(meetingId, options),
    [meetingId],
  );
  const list = useApi(fetchAttendance, { immediate: false });
  const { execute: executeList } = list;

  const fetchUpdate = useCallback(
    (options, body) => updateMeeting(meetingId, body, options),
    [meetingId],
  );
  const update = useApi(fetchUpdate, { immediate: false });

  const fetchStatus = useCallback(
    (options, state) => changeMeetingStatus(meetingId, state, options),
    [meetingId],
  );
  const status = useApi(fetchStatus, { immediate: false });

  useEffect(() => {
    executeVotes();
  }, [meetingId, executeVotes]);

  // La lista de asistencia es presidentOnly; la ruta ya exige el rol.
  useEffect(() => {
    if (role !== ROLES.PRESIDENT) return;
    executeList();
  }, [role, meetingId, executeList]);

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
    if (update.loading || status.loading) return;

    const errors = validateMeetingForm(form);
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) return;

    const result = await update.execute({
      date: form.date,
      start_time: form.start_time,
      end_time: form.end_time,
      title: form.title.trim(),
      agenda: form.agenda.trim(),
      type: form.type,
    });
    if (!result) return;

    // Cambio de estado solo si se eligió una transición (el select
    // solo ofrece las válidas para el estado actual).
    if (nextState) {
      const statusResult = await status.execute(nextState);
      if (!statusResult) return;
    }

    showToast({
      message: "Cambios guardados en la convocatoria",
      type: "success",
    });
    navigate(`/meetings/${meetingId}`);
  }

  // Errores del servidor (update o status): lista de validación o
  // mensaje genérico del ApiError.
  const apiError = update.error ?? status.error;
  const serverErrors =
    apiError?.code === "VALIDATION_ERROR" &&
    Array.isArray(apiError?.details?.errors)
      ? apiError.details.errors
      : null;
  const requestError = apiError && !serverErrors ? apiError.message : null;
  const saving = update.loading || status.loading;

  const originalState = meeting.state ?? "";
  const transitions = STATE_TRANSITIONS[originalState] ?? [];
  const stateOptions = [
    {
      value: "",
      label: `Estado actual: ${
        originalState ? getMeetingStateLabel(originalState) : "—"
      }`,
    },
    ...transitions.map((item) => ({ value: item.value, label: item.label })),
  ];

  return (
    <form className={styles.form} onSubmit={handleSubmit} noValidate>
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

      {/* Datos de la reunión (mockup: sección con icono, cabecera
          dividida y badge de convocatoria). */}
      <section className={styles.card}>
        <div className={styles["card-head"]}>
          <span className={styles["card-heading"]}>
            <CalendarIcon aria-hidden="true" />
            <h2 className={styles["card-title"]}>Datos de la reunión</h2>
          </span>
          <span className={styles["card-code"]}>
            {`CONVOCATORIA Nº ${meeting.id_meeting}`}
          </span>
        </div>

        <div className={styles["field-grid"]}>
          <div className={styles["field--6"]}>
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
                  onChange={(event) => setField("title", event.target.value)}
                />
              )}
            </FormField>
          </div>
          <div className={styles["field--3"]}>
            <FormField label="Fecha" error={fieldErrors.date} required>
              {(field) => (
                <Input
                  {...field}
                  type="date"
                  value={form.date}
                  onChange={(event) => setField("date", event.target.value)}
                />
              )}
            </FormField>
          </div>
          <div className={styles["field--3"]}>
            {transitions.length ? (
              <FormField label="Estado de la junta">
                {(field) => (
                  <Select
                    {...field}
                    options={stateOptions}
                    value={nextState}
                    onChange={(event) => setNextState(event.target.value)}
                  />
                )}
              </FormField>
            ) : (
              <div className={styles["state-note"]}>
                <span className={styles["state-note-label"]}>Estado</span>
                <span className={styles["state-note-value"]}>
                  {originalState
                    ? `${getMeetingStateLabel(originalState)} · sin acciones disponibles`
                    : "—"}
                </span>
              </div>
            )}
          </div>
          <div className={styles["field--4"]}>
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
          </div>
          <div className={styles["field--4"]}>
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
          <div className={styles["field--4"]}>
            <FormField label="Tipo de reunión">
              {(field) => (
                <Select
                  {...field}
                  options={MEETING_TYPES}
                  value={form.type}
                  onChange={(event) => setField("type", event.target.value)}
                />
              )}
            </FormField>
          </div>
        </div>
      </section>

      {/* Orden del día (mockup: textarea de puntos). */}
      <section className={styles.card}>
        <div className={styles["card-head"]}>
          <span className={styles["card-heading"]}>
            <ListIcon aria-hidden="true" />
            <h2 className={styles["card-title"]}>Orden del día</h2>
          </span>
        </div>
        <FormField
          label="Orden del día"
          hint="Cada línea puede ser un punto de la junta (opcional)."
          error={fieldErrors.agenda}
        >
          {(field) => (
            <Textarea
              {...field}
              rows={8}
              value={form.agenda}
              maxLength={AGENDA_MAX_LENGTH}
              placeholder="Escribe aquí los puntos del orden del día..."
              onChange={(event) => setField("agenda", event.target.value)}
            />
          )}
        </FormField>
      </section>

      {/* Votaciones vinculadas: solo lectura (la API no admite
          vincular/desvincular desde esta vista). */}
      <section className={styles.card}>
        <div className={styles["card-head"]}>
          <span className={styles["card-heading"]}>
            <VoteIcon aria-hidden="true" />
            <h2 className={styles["card-title"]}>Votaciones asignadas</h2>
            <span className={styles.chip}>
              {votes.data?.votes?.length
                ? `${votes.data.votes.length} ${
                    votes.data.votes.length === 1
                      ? "votación vinculada"
                      : "votaciones vinculadas"
                  }`
                : ""}
            </span>
          </span>
        </div>
        <AsyncState
          loading={votes.loading}
          error={votes.error}
          data={votes.data}
          onRetry={votes.refetch}
          isEmpty={(value) => !value?.votes?.length}
          empty={
            <p className={styles.muted}>Esta junta todavía no tiene votaciones.</p>
          }
        >
          {(value) => (
            <ul className={styles["vote-grid"]}>
              {value.votes.map((item) => {
                const voteClass = VOTE_CLASS[item.status] ?? "draft";
                const isOpen = item.status === "OPEN";
                return (
                  <li key={item.id_vote} className={styles["vote-card"]}>
                    <span
                      className={`${styles["vote-badge"]} ${
                        styles[`vote-badge--${voteClass}`]
                      }`}
                    >
                      {isOpen ? (
                        <span className={styles["vote-dot"]} aria-hidden="true" />
                      ) : null}
                      {getVoteStatusLabel(item.status)}
                    </span>
                    <p className={styles["vote-name"]}>{item.title}</p>
                    <Link
                      className={styles["vote-link"]}
                      to={`/meetings/${meetingId}/votes/${item.id_vote}`}
                    >
                      Ver detalle →
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </AsyncState>
      </section>

      {/* Asistentes: solo lectura (la API no admite añadir ni
          cambiar la asistencia de otros desde aquí). */}
      {role === ROLES.PRESIDENT ? (
        <section className={styles.card}>
          <div className={styles["card-head"]}>
            <span className={styles["card-heading"]}>
              <GroupsIcon aria-hidden="true" />
              <h2 className={styles["card-title"]}>Asistentes</h2>
            </span>
            <AttendeeMeta value={list.data} loading={list.loading} />
          </div>
          <AsyncState
            loading={list.loading}
            error={list.error}
            data={list.data}
            onRetry={list.refetch}
            isEmpty={(value) => !value?.attendees?.length}
            empty={
              <p className={styles.muted}>
                Todavía nadie ha confirmado asistencia.
              </p>
            }
          >
            {(value) => (
              <ul className={styles["attendee-grid"]}>
                {value.attendees.map((person, index) => {
                  const attendanceClass =
                    ATTENDANCE_CLASS[person.attendance_status] ?? "pending";
                  return (
                    <li
                      key={person.id_user}
                      className={styles["attendee-card"]}
                    >
                      <div className={styles["attendee-main"]}>
                        <span
                          className={`${styles["attendee-avatar"]} ${
                            index === 0 ? styles["attendee-avatar--solid"] : ""
                          }`}
                          aria-hidden="true"
                        >
                          {attendeeInitials(person.name, person.surname)}
                        </span>
                        <div className={styles["attendee-id"]}>
                          <span className={styles["attendee-name"]}>
                            {`${person.name ?? ""} ${
                              person.surname ?? ""
                            }`.trim() || "—"}
                          </span>
                          <span className={styles["attendee-sub"]}>
                            {person.housing || "—"}
                          </span>
                        </div>
                      </div>
                      <span
                        className={`${styles["attendee-badge"]} ${
                          styles[`attendee-badge--${attendanceClass}`]
                        }`}
                      >
                        {getAttendanceStatusLabel(person.attendance_status)}
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}
          </AsyncState>
        </section>
      ) : null}

      {/* Pie de acciones (mockup: Cancelar outline + guardar azul
          sobre línea divisoria). */}
      <div className={styles["form-footer"]}>
        <Button
          variant="secondary"
          onClick={() => navigate(`/meetings/${meetingId}`)}
        >
          Cancelar
        </Button>
        <Button type="submit" disabled={saving}>
          {saving ? "Guardando…" : "Guardar cambios"}
        </Button>
      </div>
    </form>
  );
}

/**
 * Contador real de asistencia en la cabecera de la sección: total
 * de la lista y desglose por estados del backend.
 *
 * @param {Object} props
 * @param {{attendees?: object[]}|null} props.value - Payload.
 * @param {boolean} props.loading - ¿Consulta en vuelo?
 * @returns {JSX.Element|null} Contador o `null` sin datos.
 */
function AttendeeMeta({ value, loading }) {
  if (loading || !value?.attendees?.length) return null;
  const attendees = value.attendees;
  const attending = attendees.filter(
    (person) => person.attendance_status === "ATTENDING",
  ).length;
  const notAttending = attendees.filter(
    (person) => person.attendance_status === "NOT_ATTENDING",
  ).length;
  const pending = attendees.length - attending - notAttending;

  return (
    <span className={styles["card-meta"]}>
      <strong className={styles["meta-strong"]}>{attendees.length}</strong>
      {` en la lista · ${attending} asistirán · ${notAttending} no asistirán · ${pending} sin confirmar`}
    </span>
  );
}
