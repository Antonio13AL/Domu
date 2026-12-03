// =============================================================
// Tests unitarios de `src/models/Meeting.js`.
// =============================================================
//
// Nivel: unitario — validación de reuniones (fecha, franja horaria,
// título), cambios de estado, confirmación de asistencia y
// proyecciones seguras. Sin Express ni MySQL.
// =============================================================

import { describe, expect, it } from "vitest";

import { MeetingModel } from "../src/models/Meeting.js";

// Reunión válida de referencia (fecha, franja, título y agenda de ejemplo).
const CREATE_VALIDO = {
  date: "2026-12-10",
  start_time: "18:00",
  end_time: "19:30",
  title: "Junta ordinaria de diciembre",
  agenda: "Presupuesto y zonas comunes",
};

// Alta de reunión: fecha, franja, título obligatorio y campos que solo
// escribe el servidor.
describe("Meeting — validateMeetingCreate", () => {
  // Mínima sin agenda ni minutes, y horas con o sin segundos: ambos
  // formatos de hora deben pasar.
  it("acepta el alta completa y la mínima (solo fecha, horas y título)", () => {
    expect(MeetingModel.validateMeetingCreate(CREATE_VALIDO)).toEqual([]);
    expect(
      MeetingModel.validateMeetingCreate({
        date: "2026-12-10",
        start_time: "18:00:00",
        end_time: "19:30:00",
        title: "Junta",
      }),
    ).toEqual([]);
  });

  // Formato ISO estricto y fecha real: «10-12-2026» y «2026-02-30» caen
  // con el mismo literal.
  it("valida la fecha con formato YYYY-MM-DD y fecha real", () => {
    expect(
      MeetingModel.validateMeetingCreate({ ...CREATE_VALIDO, date: "10-12-2026" }),
    ).toContain("La fecha debe ser una fecha válida con formato YYYY-MM-DD.");
    expect(
      MeetingModel.validateMeetingCreate({ ...CREATE_VALIDO, date: "2026-02-30" }),
    ).toContain("La fecha debe ser una fecha válida con formato YYYY-MM-DD.");
  });

  // Cierre estrictamente posterior (igual tampoco vale) y horas con dos
  // dígitos obligatorios.
  it("valida el formato de horas y exige cierre posterior a la apertura", () => {
    expect(
      MeetingModel.validateMeetingCreate({ ...CREATE_VALIDO, start_time: "8:00" }),
    ).toContain("La hora de inicio debe tener formato HH:mm o HH:mm:ss.");
    expect(
      MeetingModel.validateMeetingCreate({ ...CREATE_VALIDO, end_time: "18:00" }),
    ).toContain("La hora de finalización debe ser posterior a la de inicio.");
    expect(
      MeetingModel.validateMeetingCreate({ ...CREATE_VALIDO, start_time: "19:30", end_time: "18:00" }),
    ).toContain("La hora de finalización debe ser posterior a la de inicio.");
  });

  // Agenda tipada (no números), `minutes` prohibido en el alta y título no
  // vacío: el acta la escribe el servidor tras la junta.
  it("exige título, valida la agenda opcional y prohíbe campos extra", () => {
    expect(
      MeetingModel.validateMeetingCreate({ ...CREATE_VALIDO, title: "  " }),
    ).toContain("El título es obligatorio.");
    expect(
      MeetingModel.validateMeetingCreate({ ...CREATE_VALIDO, agenda: 42 }),
    ).toContain('El campo "agenda" debe ser texto.');
    expect(
      MeetingModel.validateMeetingCreate({ ...CREATE_VALIDO, minutes: "acta previa" }),
    ).toContain('El campo "minutes" no está permitido.');
  });
});

// Edición, ciclo de vida y asistencia del vecino: cada validador admite
// exactamente su campo.
describe("Meeting — update, estado y asistencia", () => {
  // Revalida cada campo presente con las mismas reglas que el alta (fecha y
  // hora incluidas).
  it("validateMeetingUpdate exige al menos un campo y revalida los presentes", () => {
    expect(MeetingModel.validateMeetingUpdate({})).toEqual([
      "Debe indicar al menos un campo a actualizar.",
    ]);
    expect(MeetingModel.validateMeetingUpdate({ title: "Junta reprogramada" })).toEqual([]);
    expect(
      MeetingModel.validateMeetingUpdate({ date: "2026-13-01" }),
    ).toContain("La fecha debe ser una fecha válida con formato YYYY-MM-DD.");
    expect(
      MeetingModel.validateMeetingUpdate({ start_time: "25:00" }),
    ).toContain("La hora de inicio debe tener formato HH:mm o HH:mm:ss.");
  });

  // Solo `state` con valores del enum: mandar `status` o un estado
  // inventado da error.
  it("validateMeetingStatusChange admite solo state con valor del enum", () => {
    expect(
      MeetingModel.validateMeetingStatusChange({ state: "BOGUS" }),
    ).toContain("El estado debe ser SCHEDULED, IN_PROGRESS, CLOSED o CANCELLED.");
    expect(
      MeetingModel.validateMeetingStatusChange({ status: "CLOSED" }),
    ).toContain('El campo "status" no está permitido.');
    expect(MeetingModel.validateMeetingStatusChange({ state: "CLOSED" })).toEqual([]);
  });

  // Asistencia del vecino: solo ATTENDED/ABSENT/EXCUSED y solo en
  // `attendance_status`.
  it("validateAttendanceConfirmation admite ATTENDED, ABSENT o EXCUSED", () => {
    expect(MeetingModel.validateAttendanceConfirmation({ attendance_status: "ATTENDED" })).toEqual(
      [],
    );
    expect(
      MeetingModel.validateAttendanceConfirmation({ attendance_status: "LATE" }),
    ).toContain("El estado de asistencia debe ser ATTENDED, ABSENT o EXCUSED.");
    expect(
      MeetingModel.validateAttendanceConfirmation({ status: "ATTENDED" }),
    ).toContain('El campo "status" no está permitido.');
  });
});

// Normalización de filas de MySQL a la forma que espera la API.
describe("Meeting — proyecciones seguras", () => {
  // ids string → number y date con «00:00:00» → «YYYY-MM-DD»: contrato
  // JSON estable para el cliente.
  it("toSafeMeeting normaliza fechas y horas y devuelve null sin fila", () => {
    const safe = MeetingModel.toSafeMeeting({
      id_meeting: "3",
      id_community: "1",
      date: "2026-12-10 00:00:00",
      start_time: "18:00:00",
      end_time: "19:30:00",
      title: "Junta",
      agenda: null,
      minutes: null,
      state: "SCHEDULED",
      created_at: "2026-11-11 10:00:00",
      updated_at: "2026-11-11 10:00:00",
    });

    expect(safe).toEqual({
      id_meeting: 3,
      id_community: 1,
      date: "2026-12-10",
      start_time: "18:00:00",
      end_time: "19:30:00",
      title: "Junta",
      agenda: null,
      minutes: null,
      state: "SCHEDULED",
      created_at: "2026-11-11 10:00:00",
      updated_at: "2026-11-11 10:00:00",
    });
    expect(MeetingModel.toSafeMeeting(null)).toBeNull();
  });

  // name/surname/housing pueden venir null cuando no hay JOIN de vecino:
  // se mantienen null, no se inventan.
  it("toSafeAttendance proyecta asistencia con datos personales opcionales", () => {
    const attendance = MeetingModel.toSafeAttendance({
      id_meeting: "3",
      id_user: "7",
      attendance_status: "PENDING",
      confirmed_at: null,
      name: null,
      surname: null,
      housing: null,
    });

    expect(attendance).toEqual({
      id_meeting: 3,
      id_user: 7,
      attendance_status: "PENDING",
      confirmed_at: null,
      name: null,
      surname: null,
      housing: null,
    });
    expect(MeetingModel.toSafeAttendance(null)).toBeNull();
  });
});
