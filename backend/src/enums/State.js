// Enums de dominio

// Se añade `VoteOption` aunque no lo liste: existe en el

/** Estado de una incidencia (`issues.status`). */
export const IssueStatus = Object.freeze({
  PENDING: "PENDING",
  IN_PROGRESS: "IN_PROGRESS",
  RESOLVED: "RESOLVED",
  REJECTED: "REJECTED",
});

/** Prioridad de una incidencia (`issues.priority`). */
export const IssuePriority = Object.freeze({
  LOW: "LOW",
  MEDIUM: "MEDIUM",
  HIGH: "HIGH",
  URGENT: "URGENT",
});

/** Categoría de una incidencia (`issues.category`, anulable). */
export const IssueCategory = Object.freeze({
  PLUMBING: "PLUMBING",
  ELECTRICAL: "ELECTRICAL",
  ELEVATOR: "ELEVATOR",
  CLEANING: "CLEANING",
  SECURITY: "SECURITY",
  OTHER: "OTHER",
});

/** Estado de `bookings.status`: `IN_PROGRESS` → `COMPLETED` (sistema) o `CANCELLED` (manual). */
export const BookingStatus = Object.freeze({
  IN_PROGRESS: "IN_PROGRESS",
  COMPLETED: "COMPLETED",
  CANCELLED: "CANCELLED",
});

/** Estado de `meetings.state`: avanza por reloj a `IN_PROGRESS`/`COMPLETED`; `CANCELLED` es terminal. */
export const MeetingStatus = Object.freeze({
  SCHEDULED: "SCHEDULED",
  IN_PROGRESS: "IN_PROGRESS",
  COMPLETED: "COMPLETED",
  CANCELLED: "CANCELLED",
});

/** Asistencia binaria (`meeting_attendees.attendance_status`): asistirá / no asistirá. */
export const AttendanceStatus = Object.freeze({
  PENDING: "PENDING",
  ATTENDING: "ATTENDING",
  NOT_ATTENDING: "NOT_ATTENDING",
});

/** Estado de una votación (`votes.status`). */
export const VoteStatus = Object.freeze({
  DRAFT: "DRAFT",
  OPEN: "OPEN",
  CLOSED: "CLOSED",
});

/** Opción de voto (`vote_responses.vote_option`). */
export const VoteOption = Object.freeze({
  AGREE: "AGREE",
  DISAGREE: "DISAGREE",
  NULL: "NULL",
});

/**
   * Listas blancas congeladas, una por enum, para validaciones en servicios y modelos.
 * @type {ReadonlyArray<string>}
 */
export const ISSUE_STATUS_VALUES = Object.freeze(Object.values(IssueStatus));
export const ISSUE_PRIORITY_VALUES = Object.freeze(Object.values(IssuePriority));
export const ISSUE_CATEGORY_VALUES = Object.freeze(Object.values(IssueCategory));
export const BOOKING_STATUS_VALUES = Object.freeze(Object.values(BookingStatus));
export const MEETING_STATUS_VALUES = Object.freeze(Object.values(MeetingStatus));
export const ATTENDANCE_STATUS_VALUES = Object.freeze(Object.values(AttendanceStatus));
export const VOTE_STATUS_VALUES = Object.freeze(Object.values(VoteStatus));
export const VOTE_OPTION_VALUES = Object.freeze(Object.values(VoteOption));

/**
   * Fabrica una función validadora de enum.
 * @param {ReadonlyArray<string>} values - Lista blanca congelada.
 * @returns {(value: unknown) => boolean} Validador de tipo.
 */
function createValidator(values) {
  return function isEnumValue(value) {
    return typeof value === "string" && values.includes(value);
  };
}

export const isIssueStatus = createValidator(ISSUE_STATUS_VALUES);
export const isIssuePriority = createValidator(ISSUE_PRIORITY_VALUES);
export const isIssueCategory = createValidator(ISSUE_CATEGORY_VALUES);
export const isBookingStatus = createValidator(BOOKING_STATUS_VALUES);
export const isMeetingStatus = createValidator(MEETING_STATUS_VALUES);
export const isAttendanceStatus = createValidator(ATTENDANCE_STATUS_VALUES);
export const isVoteStatus = createValidator(VOTE_STATUS_VALUES);
export const isVoteOption = createValidator(VOTE_OPTION_VALUES);
