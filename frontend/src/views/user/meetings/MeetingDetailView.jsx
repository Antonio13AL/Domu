import { useCallback, useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import {
  changeMeetingStatus,
  confirmAttendance,
  getAttendance,
  getMeeting,
} from "../../../api/meetingsApi.js";
import { getVotes } from "../../../api/votesApi.js";
import ArrowIcon from "../../../assets/arrow.svg?react";
import CalendarIcon from "../../../assets/calendar.svg?react";
import ClockIcon from "../../../assets/clock.svg?react";
import AsyncState from "../../../components/states/AsyncState.jsx";
import Alert from "../../../components/ui/Alert.jsx";
import Button from "../../../components/ui/Button.jsx";
import ConfirmDialog from "../../../components/ui/ConfirmDialog.jsx";
import { useApi } from "../../../hooks/useApi.jsx";
import { useAuth } from "../../../hooks/useAuth.jsx";
import { useDocumentTitle } from "../../../hooks/useDocumentTitle.jsx";
import { useUiStore } from "../../../stores/uiStore.js";
import {
  formatDateTime,
  formatTime,
  getAttendanceStatusLabel,
  getMeetingStateLabel,
  getVoteStatusLabel,
  toLocalSchedule,
  toLocalStamp,
  toLocalVote,
} from "../../../utils/formatters.js";
import { ROLES } from "../../../utils/permissions.js";
import styles from "./MeetingDetailView.module.css";

/** Estados de junta → clase de la píldora de cabecera. */
const STATE_CLASS = Object.freeze({
  SCHEDULED: "scheduled",
  IN_PROGRESS: "in_progress",
  COMPLETED: "completed",
  CANCELLED: "cancelled",
});

/** Estados de votación → clase del badge de fila. */
const VOTE_CLASS = Object.freeze({
  DRAFT: "draft",
  OPEN: "open",
  CLOSED: "closed",
});

/** Estados de asistencia → clase del badge de ficha. */
const ATTENDANCE_CLASS = Object.freeze({
  ATTENDING: "attending",
  NOT_ATTENDING: "not_attending",
});

/** Días de la semana en español (formato largo). */
const WEEKDAYS = Object.freeze([
  "domingo",
  "lunes",
  "martes",
  "miércoles",
  "jueves",
  "viernes",
  "sábado",
]);

/** Meses en español (formato largo). */
const MONTHS = Object.freeze([
  "enero",
  "febrero",
  "marzo",
  "abril",
  "mayo",
  "junio",
  "julio",
  "agosto",
  "septiembre",
  "octubre",
  "noviembre",
  "diciembre",
]);

/**
 * Fecha larga en español («Viernes, 24 de Noviembre
 *
 * @param {string} [value] - Fecha `YYYY-MM-DD` del backend.
 * @returns {string} Fecha legible o `—`.
 */
function formatLongDate(value) {
  const iso = typeof value === "string" ? value.slice(0, 10) : "";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return "—";
  const [year, month, day] = iso.split("-").map(Number);
  const date = new Date(year, month - 1, day);
  const weekday = WEEKDAYS[date.getDay()] ?? "";
  const monthName = MONTHS[month - 1] ?? "";
  const text = `${weekday}, ${day} de ${monthName} de ${year}`;
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/**
 * Puntos del orden del día: el backend guarda `agenda` como texto
 *
 * @param {string} [agenda] - Texto del orden del día.
 * @returns {string[]} Líneas/puntos a mostrar.
 */
function splitAgenda(agenda) {
  return String(agenda ?? "")
    .split("\n")
    .map((line) => line.replace(/^\s*\d+[.)-]\s*/, "").trim())
    .filter(Boolean);
}

/**
 * Subtítulo real de una votación del listado: descripción si la hay, si no, el estado.
 *
 * @param {object} item - Votación del payload.
 * @returns {string} Subtítulo honesto para la fila.
 */
function voteSubtitle(item) {
  if (item.description) return item.description;
  if (item.status === "OPEN") {
    return item.closes_at
      ? `Cierra el ${formatDateTime(item.closes_at)}`
      : "Votación abierta";
  }
  if (item.status === "CLOSED") {
    return item.closes_at
      ? `Cerrada el ${formatDateTime(item.closes_at)}`
      : "Votación cerrada";
  }
  return "Borrador: aún sin abrir";
}

/** Iniciales de un asistente para el avatar («ÁM»). */
function attendeeInitials(name, surname) {
  return `${(name ?? "").charAt(0)}${(surname ?? "").charAt(0)}`.toUpperCase() || "—";
}

/**
 * Detalle de una junta (`/meetings/:meetingId`).
 *
 * @returns {JSX.Element} Detalle con un único `h1`.
 */
export default function MeetingDetailView() {
  const { meetingId } = useParams();
  const { role } = useAuth();
  const isPresident = role === ROLES.PRESIDENT;
  const isNeighbor = role === ROLES.NEIGHBOR;

  const fetchMeeting = useCallback(
    (options) => getMeeting(meetingId, options),
    [meetingId],
  );
  const detail = useApi(fetchMeeting, { immediate: false });
  const { execute: executeDetail } = detail;
  useDocumentTitle(detail.data?.meeting?.title ?? "Detalle de junta");

  const fetchAttendanceList = useCallback(
    async (options) => {
      const payload = await getAttendance(meetingId, options);
      // Estándar de fechas: `confirmed_at` del backend en hora local.
      return {
        ...payload,
        attendees: (payload.attendees ?? []).map((person) => ({
          ...person,
          confirmed_at: person.confirmed_at
            ? toLocalStamp(person.confirmed_at) ?? person.confirmed_at
            : person.confirmed_at,
        })),
      };
    },
    [meetingId],
  );
  const list = useApi(fetchAttendanceList, { immediate: false });
  const { execute: executeList } = list;

  const fetchConfirm = useCallback(
    (options, attendanceStatus) =>
      confirmAttendance(meetingId, attendanceStatus, options),
    [meetingId],
  );
  const confirm = useApi(fetchConfirm, { immediate: false });

  // `limit: 100` (máximo del backend): son las votaciones de UNA junta y el listado no tiene paginación; con el límite por defecto (20) podrían ocultarse sin aviso.
  const fetchVotes = useCallback(
    async (options) => {
      const payload = await getVotes(meetingId, { limit: 100 }, options);
      // Estándar de fechas: ventana de la votación en hora local.
      return {
        ...payload,
        votes: (payload.votes ?? []).map(toLocalVote),
      };
    },
    [meetingId],
  );
  const votes = useApi(fetchVotes, { immediate: false });
  const { execute: executeVotes } = votes;

  /** Estado de asistencia registrado por el usuario (si lo confirma). */
  const [myAttendance, setMyAttendance] = useState(null);

  // Detalle siempre; la lista solo para presidente (si no, 403 del backend).
  useEffect(() => {
    executeDetail();
  }, [meetingId, executeDetail]);

  useEffect(() => {
    if (!isPresident) return;
    executeList();
  }, [isPresident, meetingId, executeList]);

  // Votaciones de la junta: cualquier miembro (la ruta solo pide token).
  useEffect(() => {
    executeVotes();
  }, [meetingId, executeVotes]);

  /** Confirma la asistencia y guarda la respuesta del servidor. */
  async function handleConfirm(attendanceStatus) {
    const result = await confirm.execute(attendanceStatus);
    if (result) {
      setMyAttendance({
        ...result.attendance,
        // Estándar de fechas: `confirmed_at` del backend en hora local.
        confirmed_at: result.attendance.confirmed_at
          ? toLocalStamp(result.attendance.confirmed_at) ??
            result.attendance.confirmed_at
          : result.attendance.confirmed_at,
      });
    }
  }

  const meeting = detail.data?.meeting ?? null;
  const isCancelled = meeting?.state === "CANCELLED";
  const isCancellable =
    meeting?.state === "SCHEDULED" || meeting?.state === "IN_PROGRESS";
  // Anular junta (solo presidencia): confirmación + refetch.
  const [cancelOpen, setCancelOpen] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const showToast = useUiStore((s) => s.showToast);
  /** Anula la junta y recarga el detalle. */
  const handleCancelConfirm = useCallback(async () => {
    setCancelling(true);
    try {
      await changeMeetingStatus(meetingId, "CANCELLED");
      showToast({ message: "Junta anulada correctamente.", type: "success" });
      setCancelOpen(false);
      await executeDetail();
    } catch (err) {
      showToast({
        message: err?.message || "No se pudo anular la junta.",
        type: "error",
      });
    } finally {
      setCancelling(false);
    }
  }, [meetingId, executeDetail, showToast]);
  const stateClass = meeting ? STATE_CLASS[meeting.state] ?? "scheduled" : "";

  return (
    <section className={styles.view} aria-labelledby="meeting-title">
      <div>
        <Link className={styles["back-link"]} to="/meetings">
          ← Volver a Juntas
        </Link>
      </div>

      <header className={styles.header}>
        <p className={styles.kicker}>Gobernanza y participación</p>
        <div className={styles["title-row"]}>
          <h1 id="meeting-title" className={styles.title}>
            {meeting?.title ?? "Detalle de junta"}
          </h1>
                        {/* Píldora de estado real (píldora emerald con punto; aquí, color semántico del estado). */}
          {meeting ? (
            <span
              className={`${styles["state-pill"]} ${
                styles[`state-pill--${stateClass}`]
              }`}
            >
              <span className={styles["state-dot"]} aria-hidden="true" />
              {getMeetingStateLabel(meeting.state)}
            </span>
          ) : null}
        </div>
      </header>

      <AsyncState
        loading={detail.loading}
        error={detail.error}
        data={detail.data}
        onRetry={detail.refetch}
      >
        {(payload) => {
          const current = toLocalSchedule(payload.meeting);
          const schedule = current.end_time
            ? `${formatTime(current.start_time)} – ${formatTime(current.end_time)}`
            : formatTime(current.start_time);
          const points = splitAgenda(current.agenda);

          return (
            <>
                                {/* Datos de la Reunión (h2 kicker + código de convocatoria y tres cajas slate). */}
              <section className={styles.card}>
                <div className={styles["card-head"]}>
                  <h2 className={styles["card-title"]}>
                    Datos de la Reunión
                  </h2>
                  <span className={styles["card-code"]}>
                    {`CONVOCATORIA Nº ${current.id_meeting}`}
                  </span>
                </div>
                <div className={styles["data-grid"]}>
                  <div className={styles["data-box"]}>
                    <span className={styles["data-label"]}>
                      Título de la Junta
                    </span>
                    <span className={styles["data-value"]}>
                      {current.title}
                    </span>
                  </div>
                  <div className={styles["data-box"]}>
                    <span className={styles["data-label"]}>Fecha</span>
                    <span className={styles["data-value"]}>
                      <CalendarIcon aria-hidden="true" />
                      {formatLongDate(current.date)}
                    </span>
                  </div>
                  <div className={styles["data-box"]}>
                    <span className={styles["data-label"]}>
                      Horario (Inicio / Finalización)
                    </span>
                    <span className={styles["data-value"]}>
                      <ClockIcon aria-hidden="true" />
                      {schedule}
                    </span>
                  </div>
                </div>
              </section>

                                {/* Orden del día: puntos numerados; el backend guarda texto libre, cada línea es un punto. */}
              <section className={styles.card}>
                <div className={styles["card-head"]}>
                  <h2 className={styles["card-title"]}>Orden del día</h2>
                  <span className={styles["card-meta"]}>
                    {points.length
                      ? `${points.length} ${
                          points.length === 1 ? "punto programado" : "puntos programados"
                        }`
                      : ""}
                  </span>
                </div>
                {points.length ? (
                  <ol className={styles.points}>
                    {points.map((point, index) => (
                      <li key={point} className={styles.point}>
                        <span
                          className={`${styles["point-num"]} ${
                            styles[
                              `point-num--${["blue", "solid", "slate"][index % 3]}`
                            ]
                          }`}
                          aria-hidden="true"
                        >
                          {String(index + 1).padStart(2, "0")}
                        </span>
                        <div className={styles["point-body"]}>
                          <p className={styles["point-text"]}>{point}</p>
                        </div>
                      </li>
                    ))}
                  </ol>
                ) : (
                  <p className={styles.muted}>
                    Sin orden del día publicado.
                  </p>
                )}
              </section>

              {/* Acta (texto libre del backend). */}
              <section className={styles.card}>
                <div className={styles["card-head"]}>
                  <h2 className={styles["card-title"]}>Acta</h2>
                </div>
                {current.minutes ? (
                  <p className={styles.text}>{current.minutes}</p>
                ) : (
                  <p className={styles.muted}>
                    El acta se publicará cuando la presidencia cierre la
                    junta.
                  </p>
                )}
              </section>

                                {/* Votaciones asignadas (filas con badge y acción; sin resultados inventados). */}
              <section className={styles.card}>
                <div className={styles["card-head"]}>
                  <h2 className={styles["card-title"]}>Votaciones</h2>
                  <span className={styles["card-meta"]}>
                    {votes.data?.votes?.length
                      ? `${votes.data.votes.length} ${
                          votes.data.votes.length === 1
                            ? "votación vinculada"
                            : "votaciones vinculadas"
                        }`
                      : ""}
                  </span>
                </div>
                <AsyncState
                  loading={votes.loading}
                  error={votes.error}
                  data={votes.data}
                  onRetry={votes.refetch}
                  isEmpty={(value) => !value?.votes?.length}
                  empty={
                    <p className={styles.muted}>
                      Esta junta todavía no tiene votaciones.
                    </p>
                  }
                >
                  {(value) => (
                    <ul className={styles["vote-list"]}>
                      {value.votes.map((item) => {
                        const voteClass =
                          VOTE_CLASS[item.status] ?? "draft";
                        const isOpen = item.status === "OPEN";
                        return (
                          <li
                            key={item.id_vote}
                            className={`${styles["vote-row"]} ${
                              isOpen ? styles["vote-row--open"] : ""
                            }`}
                          >
                            <div className={styles["vote-info"]}>
                              <span className={styles["vote-title"]}>
                                <Link
                                  className={styles["vote-link"]}
                                  to={`/meetings/${meetingId}/votes/${item.id_vote}`}
                                >
                                  {item.title}
                                </Link>
                              </span>
                              <span className={styles["vote-sub"]}>
                                {voteSubtitle(item)}
                              </span>
                            </div>
                            <div className={styles["vote-side"]}>
                              <span
                                className={`${styles["vote-badge"]} ${
                                  styles[`vote-badge--${voteClass}`]
                                }`}
                              >
                                {isOpen ? (
                                  <span
                                    className={styles["vote-dot"]}
                                    aria-hidden="true"
                                  />
                                ) : null}
                                {getVoteStatusLabel(item.status)}
                              </span>
                              <Link
                                className={`${styles["vote-action"]} ${
                                  isOpen ? styles["vote-action--primary"] : ""
                                }`}
                                to={`/meetings/${meetingId}/votes/${item.id_vote}`}
                              >
                                {isOpen ? "Votar ahora" : "Ver detalle →"}
                              </Link>
                            </div>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </AsyncState>
              </section>

              {/* Confirmación de asistencia (solo NEIGHBOR). */}
              {isNeighbor ? (
                <section className={styles.card}>
                  <div className={styles["card-head"]}>
                    <h2 className={styles["card-title"]}>Tu asistencia</h2>
                  </div>
                  {confirm.error ? (
                    <Alert variant="danger" title="No se pudo confirmar">
                      {confirm.error.message}
                    </Alert>
                  ) : null}
                  {myAttendance ? (
                    <Alert variant="success" title="Asistencia registrada">
                      {getAttendanceStatusLabel(myAttendance.attendance_status)}
                      {myAttendance.confirmed_at
                        ? ` · ${formatDateTime(myAttendance.confirmed_at)}`
                        : ""}
                    </Alert>
                  ) : null}

                  {isCancelled ? (
                    <p className={styles.muted}>
                      La reunión está cancelada y no admite confirmación de
                      asistencia.
                    </p>
                  ) : (
                    <div className={styles.attendance}>
                      <p
                        id="attendance-question"
                        className={styles["attendance-label"]}
                      >
                        ¿Asistirás a esta junta?
                      </p>
                                                {/* Grupo con nombre accesible: los lectores de pantalla anuncian el contexto antes de cada opción (WCAG 1.3.1 / 4.1.2). */}
                      <div
                        className={styles["attendance-actions"]}
                        role="group"
                        aria-labelledby="attendance-question"
                      >
                        <Button
                          variant="success"
                          disabled={confirm.loading}
                          onClick={() => handleConfirm("ATTENDING")}
                        >
                          Asistiré
                        </Button>
                        <Button
                          variant="secondary"
                          disabled={confirm.loading}
                          onClick={() => handleConfirm("NOT_ATTENDING")}
                        >
                          No asistiré
                        </Button>
                      </div>
                    </div>
                  )}
                </section>
              ) : null}

                                {/* Asistentes (solo PRESIDENT): fichas con avatar en vez de tabla. */}
              {isPresident ? (
                <section className={styles.card}>
                  <div className={styles["card-head"]}>
                    <h2 className={styles["card-title"]}>Asistentes</h2>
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
                            ATTENDANCE_CLASS[person.attendance_status] ??
                            "pending";
                          return (
                            <li
                              key={person.id_user}
                              className={styles["attendee-card"]}
                            >
                              <div className={styles["attendee-main"]}>
                                <span
                                  className={`${styles["attendee-avatar"]} ${
                                    index === 0
                                      ? styles["attendee-avatar--solid"]
                                      : ""
                                  }`}
                                  aria-hidden="true"
                                >
                                  {attendeeInitials(
                                    person.name,
                                    person.surname,
                                  )}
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
                                {getAttendanceStatusLabel(
                                  person.attendance_status,
                                )}
                              </span>
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </AsyncState>
                </section>
              ) : null}

                                {/* Pie de navegación (botón «Volver» sobre línea divisoria; «Editar» abre el formulario de edición —PATCH real— solo para presidencia). */}
              <div className={styles["footer-actions"]}>
                <Link className={styles["back-btn"]} to="/meetings">
                  <ArrowIcon aria-hidden="true" />
                  Volver
                </Link>
                {isPresident ? (
                  <div className={styles["footer-right"]}>
                    {isCancellable ? (
                      <button
                        type="button"
                        className={styles["cancel-btn"]}
                        onClick={() => setCancelOpen(true)}
                      >
                        Anular junta
                      </button>
                    ) : null}
                    <Link
                      className={styles["edit-btn"]}
                      to={`/meetings/${meetingId}/edit`}
                    >
                      Editar
                    </Link>
                  </div>
                ) : null}
              </div>
            </>
          );
        }}
      </AsyncState>
      <ConfirmDialog
        open={cancelOpen}
        onClose={() => setCancelOpen(false)}
        onConfirm={handleCancelConfirm}
        title="Anular junta"
        message={`Se anulará la junta «${meeting?.title ?? ""}». Esta acción no se puede deshacer.`}
        confirmLabel="Anular junta"
        loading={cancelling}
      />
    </section>
  );
}

/**
 * Contador real de asistencia en la cabecera de la sección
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
