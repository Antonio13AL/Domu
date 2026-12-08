import { formatDate, formatTime } from "../../../utils/formatters.js";
import Card from "../../../components/ui/Card.jsx";
import styles from "./NextEvent.module.css";

/**
 * Próximos eventos del panel: próxima reunión y próxima
 * reserva.
 *
 * @param {Object} [props]
 * @param {{title: string, date: string, start_time: string, end_time: string}|null} [props.meeting] -
 *   Próxima reunión de la comunidad (`next_meeting`).
 * @param {{space_name: string, booking_date: string, start_time: string, end_time: string}|null} [props.booking] -
 *   Próxima reserva del usuario (`next_booking`).
 * @returns {JSX.Element|null} Sección con las tarjetas de eventos o `null`.
 */
export default function NextEvent({ meeting = null, booking = null }) {
  if (!meeting && !booking) return null;

  return (
    <section className={styles.section} aria-labelledby="next-event-title">
      <h2 id="next-event-title" className={styles.title}>
        A continuación
      </h2>
      <div className={styles.grid}>
        {meeting ? (
          <Card title="Próxima reunión">
            <p className={styles.event}>{meeting.title}</p>
            <p className={styles.meta}>
              {formatDate(meeting.date)} · {formatTime(meeting.start_time)}
              {" – "}
              {formatTime(meeting.end_time)}
            </p>
          </Card>
        ) : null}
        {booking ? (
          <Card title="Próxima reserva">
            <p className={styles.event}>{booking.space_name}</p>
            <p className={styles.meta}>
              {formatDate(booking.booking_date)} · {formatTime(booking.start_time)}
              {" – "}
              {formatTime(booking.end_time)}
            </p>
          </Card>
        ) : null}
      </div>
    </section>
  );
}
