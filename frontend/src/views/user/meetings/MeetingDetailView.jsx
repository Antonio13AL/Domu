import { useCallback, useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import {
  confirmAttendance,
  getAttendance,
  getMeeting,
} from "../../../api/meetingsApi.js";
import { getVotes } from "../../../api/votesApi.js";
import AsyncState from "../../../components/states/AsyncState.jsx";
import Alert from "../../../components/ui/Alert.jsx";
import Badge from "../../../components/ui/Badge.jsx";
import Button from "../../../components/ui/Button.jsx";
import Card from "../../../components/ui/Card.jsx";
import DataTable from "../../../components/ui/DataTable.jsx";
import { useApi } from "../../../hooks/useApi.jsx";
import { useAuth } from "../../../hooks/useAuth.jsx";
import { useDocumentTitle } from "../../../hooks/useDocumentTitle.jsx";
import {
  formatDate,
  formatDateTime,
  formatTime,
  getAttendanceStatusLabel,
  getMeetingStateLabel,
  getVoteStatusLabel,
} from "../../../utils/formatters.js";
import { ROLES } from "../../../utils/permissions.js";
import styles from "./MeetingDetailView.module.css";

/** Variante semántica del `Badge` por estado de junta (igual que el listado). */
const STATE_VARIANTS = Object.freeze({
  SCHEDULED: "warning",
  IN_PROGRESS: "info",
  CLOSED: "success",
  CANCELLED: "danger",
});

/** Variante semántica del `Badge` por estado de asistencia. */
const ATTENDANCE_VARIANTS = Object.freeze({
  PENDING: "warning",
  ATTENDED: "success",
  ABSENT: "danger",
  EXCUSED: "info",
});

/** Variante semántica del `Badge` por estado de votación. */
const VOTE_VARIANTS = Object.freeze({
  DRAFT: "neutral",
  OPEN: "info",
  CLOSED: "success",
});

/** Columnas del listado de asistencia (compartidas por tabla y tarjetas). */
const ATTENDEE_COLUMNS = [
  {
    key: "name",
    header: "Miembro",
    render: (row) => `${row.name ?? ""} ${row.surname ?? ""}`.trim() || "—",
  },
  {
    key: "housing",
    header: "Vivienda",
    render: (row) => row.housing || "—",
  },
  {
    key: "attendance_status",
    header: "Estado",
    render: (row) => (
      <Badge variant={ATTENDANCE_VARIANTS[row.attendance_status] ?? "neutral"}>
        {getAttendanceStatusLabel(row.attendance_status)}
      </Badge>
    ),
  },
];

/**
 * Detalle de una junta (`/meetings/:meetingId`).
 *
 * Tres bloques con permisos distintos, tal y como los expone la API:
 *
 * - **Detalle** (`GET /meetings/:id`): cualquier miembro. Acta
 *   (`minutes`) y orden del día (`agenda`) con texto libre; sin acta
 *   todavía se indica que la publicará la presidencia.
 * - **Confirmación de asistencia** (`PUT …/attendance`): solo
 *   `NEIGHBOR` (la ruta es `neighborOnly`) y solo si la junta no está
 *   cancelada (el backend responde `409`; el formulario se oculta como
 *   anticipación de esa regla y el `409` se pinta si llega igual — la
 *   carrera entre carga y clic). La respuesta confirma el estado
 *   registrado (`attendance_status` + `confirmed_at`); **no existe un
 *   GET de «mi asistencia»**, así que antes de confirmar no se puede
 *   mostrar el estado previo.
 * - **Listado de asistencia** (`GET …/attendance`): solo `PRESIDENT`
 *   (la ruta es `presidentOnly`); sin esta comprobación el backend
 *   respondería 403, así que la vista no lo pide nunca a un vecino.
 *
 * El `h1` (título de la junta, con «Detalle de junta» mientras carga)
 * vive fuera de `AsyncState` para que la página siempre tenga encabezado.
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
    (options) => getAttendance(meetingId, options),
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

  // `limit: 100` (máximo del backend): son las votaciones de UNA junta
  // y el listado no tiene paginación; con el límite por defecto (20)
  // podrían ocultarse sin aviso.
  const fetchVotes = useCallback(
    (options) => getVotes(meetingId, { limit: 100 }, options),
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
      setMyAttendance(result.attendance);
    }
  }

  const meeting = detail.data?.meeting ?? null;
  const isCancelled = meeting?.state === "CANCELLED";

  return (
    <section className={styles.view} aria-labelledby="meeting-title">
      <header className={styles.header}>
        <h1 id="meeting-title" className={styles.title}>
          {meeting?.title ?? "Detalle de junta"}
        </h1>
        {meeting ? (
          <div className={styles.meta}>
            <Badge variant={STATE_VARIANTS[meeting.state] ?? "neutral"}>
              {getMeetingStateLabel(meeting.state)}
            </Badge>
            <span className={styles.when}>
              {formatDate(meeting.date)} · {formatTime(meeting.start_time)}
              {meeting.end_time ? ` – ${formatTime(meeting.end_time)}` : ""}
            </span>
          </div>
        ) : null}
      </header>

      <AsyncState
        loading={detail.loading}
        error={detail.error}
        data={detail.data}
        onRetry={detail.refetch}
      >
        {(payload) => {
          const current = payload.meeting;
          return (
            <>
              <Card title="Orden del día" titleAs="h2">
                {current.agenda ? (
                  <p className={styles.text}>{current.agenda}</p>
                ) : (
                  <p className={styles.muted}>Sin orden del día publicado.</p>
                )}
              </Card>

              <Card title="Acta" titleAs="h2">
                {current.minutes ? (
                  <p className={styles.text}>{current.minutes}</p>
                ) : (
                  <p className={styles.muted}>
                    El acta se publicará cuando la presidencia cierre la
                    junta.
                  </p>
                )}
              </Card>

              {/* Punto de entrada a las votaciones de la junta. */}
              <Card title="Votaciones" titleAs="h2">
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
                      {value.votes.map((item) => (
                        <li
                          key={item.id_vote}
                          className={styles["vote-item"]}
                        >
                          <Link
                            className={styles["vote-link"]}
                            to={`/meetings/${meetingId}/votes/${item.id_vote}`}
                          >
                            {item.title}
                          </Link>
                          <Badge
                            variant={VOTE_VARIANTS[item.status] ?? "neutral"}
                          >
                            {getVoteStatusLabel(item.status)}
                          </Badge>
                        </li>
                      ))}
                    </ul>
                  )}
                </AsyncState>
              </Card>

              {isNeighbor ? (
                <Card title="Tu asistencia" titleAs="h2">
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
                      {/* Grupo con nombre accesible: los lectores de
                          pantalla anuncian el contexto antes de cada
                          opción (WCAG 1.3.1 / 4.1.2). */}
                      <div
                        className={styles["attendance-actions"]}
                        role="group"
                        aria-labelledby="attendance-question"
                      >
                        <Button
                          variant="success"
                          disabled={confirm.loading}
                          onClick={() => handleConfirm("ATTENDED")}
                        >
                          Asistiré
                        </Button>
                        <Button
                          variant="secondary"
                          disabled={confirm.loading}
                          onClick={() => handleConfirm("ABSENT")}
                        >
                          No asistiré
                        </Button>
                        <Button
                          variant="ghost"
                          disabled={confirm.loading}
                          onClick={() => handleConfirm("EXCUSED")}
                        >
                          Justificar ausencia
                        </Button>
                      </div>
                    </div>
                  )}
                </Card>
              ) : null}

              {isPresident ? (
                <Card title="Asistentes" titleAs="h2">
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
                      <DataTable
                        columns={ATTENDEE_COLUMNS}
                        rows={value.attendees}
                        rowKey="id_user"
                        caption="Asistencia a la junta"
                      />
                    )}
                  </AsyncState>
                </Card>
              ) : null}
            </>
          );
        }}
      </AsyncState>
    </section>
  );
}
