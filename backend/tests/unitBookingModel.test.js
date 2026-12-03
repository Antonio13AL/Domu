// =============================================================
// Tests unitarios de `src/models/Booking.js`.
// =============================================================
//
// Nivel: unitario — validación de reservas con `referenceDate`
// explícita (nunca el reloj): ventana de antelación, duración,
// franja horaria y cambio de estado. Sin Express ni MySQL.
// =============================================================

import { describe, expect, it } from "vitest";

import { BookingModel, BOOKING_MAX_ADVANCE_DAYS } from "../src/models/Booking.js";

// Fecha de referencia fija para todas las comprobaciones.
const HOY = "2026-12-03";

// Reserva válida de referencia, dentro de la ventana de antelación
// respecto a HOY.
const CREATE_VALIDO = {
  space_name: "Sala de actos",
  booking_date: "2026-12-10",
  start_time: "10:00",
  end_time: "11:00",
  notes: "Reunión de la comunidad de vecinos",
};

// Alta de reserva con `referenceDate` explícita: antelación, franja,
// duración y lista blanca.
describe("Booking — validateBookingCreate", () => {
  // También acepta `referenceDate` como objeto Date y `notes` ausente:
  // ninguno de los dos debe romper el alta.
  it("acepta una reserva dentro de la ventana y con duración válida", () => {
    expect(BookingModel.validateBookingCreate(CREATE_VALIDO, HOY)).toEqual([]);
    expect(
      BookingModel.validateBookingCreate(
        { ...CREATE_VALIDO, notes: undefined },
        new Date(Date.UTC(2026, 11, 3)),
      ),
    ).toEqual([]);
  });

  // Límite exacto de 30 días: HOY+30 (2027-01-02) pasa y HOY+31 no; un
  // desfase de un día bloquearía reservas legítimas.
  it("impide reservar en fechas pasadas y más allá del límite de antelación", () => {
    expect(
      BookingModel.validateBookingCreate({ ...CREATE_VALIDO, booking_date: "2026-12-02" }, HOY),
    ).toContain("La fecha de reserva no puede ser anterior a hoy.");

    const limite = "2027-01-02"; // HOY + 30 días
    const fuera = "2027-01-03"; // HOY + 31 días
    expect(BOOKING_MAX_ADVANCE_DAYS.value).toBe(30);
    expect(BookingModel.validateBookingCreate({ ...CREATE_VALIDO, booking_date: limite }, HOY)).toEqual(
      [],
    );
    expect(
      BookingModel.validateBookingCreate({ ...CREATE_VALIDO, booking_date: fuera }, HOY),
    ).toContain("La fecha de reserva no puede superar los 30 días de antelación.");
  });

  // Formato ISO estricto («10/12/2026» se rechaza) y cierre posterior al
  // inicio: todo antes de tocar la BD.
  it("valida el espacio, la fecha y la franja horaria", () => {
    expect(
      BookingModel.validateBookingCreate({ ...CREATE_VALIDO, space_name: "  " }, HOY),
    ).toContain("El espacio a reservar es obligatorio.");
    expect(
      BookingModel.validateBookingCreate({ ...CREATE_VALIDO, booking_date: "10/12/2026" }, HOY),
    ).toContain("La fecha de reserva debe ser una fecha válida con formato YYYY-MM-DD.");
    expect(
      BookingModel.validateBookingCreate(
        { ...CREATE_VALIDO, start_time: "11:00", end_time: "10:00" },
        HOY,
      ),
    ).toContain("La hora de finalización debe ser posterior a la de inicio.");
  });

  // 15 minutos < 30 y 5 horas > 240: los dos límites son exactos (30 y
  // 240 minutos), no aproximados.
  it("respeta los límites de duración mínima (30 min) y máxima (240 min)", () => {
    expect(
      BookingModel.validateBookingCreate(
        { ...CREATE_VALIDO, start_time: "10:00", end_time: "10:15" },
        HOY,
      ),
    ).toContain("La reserva debe durar al menos 30 minutos.");
    expect(
      BookingModel.validateBookingCreate(
        { ...CREATE_VALIDO, start_time: "10:00", end_time: "15:00" },
        HOY,
      ),
    ).toContain("La reserva no puede superar las 240 minutos (4 horas).");
  });

  // `status` e `id_user` los pone el servidor (PENDING y usuario
  // autenticado): el cliente solo propone la reserva.
  it("rechaza campos fuera de la lista blanca (anti mass-assignment)", () => {
    const errors = BookingModel.validateBookingCreate(
      { ...CREATE_VALIDO, status: "CONFIRMED", id_user: 9 },
      HOY,
    );
    expect(errors).toContain('El campo "status" no está permitido.');
    expect(errors).toContain('El campo "id_user" no está permitido.');
  });
});

// Actualización, cambio de estado y normalización de la fila para la API.
describe("Booking — update, estado y proyección", () => {
  // Revalida con la misma referenceDate: no se puede editar hacia el pasado
  // ni saltarse el límite de antelación.
  it("validateBookingUpdate exige al menos un campo y revalida los presentes", () => {
    expect(BookingModel.validateBookingUpdate({}, HOY)).toEqual([
      "Debe indicar al menos un campo a actualizar.",
    ]);
    expect(
      BookingModel.validateBookingUpdate({ booking_date: "2026-12-11" }, HOY),
    ).toEqual([]);
    expect(
      BookingModel.validateBookingUpdate({ start_time: "25:00" }, HOY),
    ).toContain("La hora de inicio debe tener formato HH:mm o HH:mm:ss.");
    expect(
      BookingModel.validateBookingUpdate({ booking_date: "2026-12-01" }, HOY),
    ).toContain("La fecha de reserva no puede ser anterior a hoy.");
  });

  // El cliente solo confirma, cancela o rechaza: PENDING es el estado
  // inicial y `state` (nombre equivocado) no es el campo.
  it("validateBookingStatusChange admite CONFIRMED, CANCELLED o REJECTED", () => {
    expect(BookingModel.validateBookingStatusChange({ status: "CANCELLED" })).toEqual([]);
    expect(
      BookingModel.validateBookingStatusChange({ status: "PENDING" }),
    ).toContain("El estado debe ser CONFIRMED, CANCELLED o REJECTED.");
    expect(
      BookingModel.validateBookingStatusChange({ state: "CONFIRMED" }),
    ).toContain('El campo "state" no está permitido.');
  });

  // MySQL devuelve ids como string y la fecha con «00:00:00»: se pasan a
  // number y a YYYY-MM-DD; null cuando no hay fila.
  it("toSafeBooking normaliza ids, fechas y revisión, y devuelve null sin fila", () => {
    const safe = BookingModel.toSafeBooking({
      id_booking: "5",
      id_community: "1",
      id_user: "7",
      space_name: "Sala de actos",
      booking_date: "2026-12-10 00:00:00",
      start_time: "10:00:00",
      end_time: "11:00:00",
      status: "CONFIRMED",
      notes: null,
      reviewed_by: null,
      reviewed_at: null,
      created_at: "2026-12-01 09:00:00",
      updated_at: "2026-12-01 09:05:00",
    });

    expect(safe).toEqual({
      id_booking: 5,
      id_community: 1,
      id_user: 7,
      space_name: "Sala de actos",
      booking_date: "2026-12-10",
      start_time: "10:00:00",
      end_time: "11:00:00",
      status: "CONFIRMED",
      notes: null,
      reviewed_by: null,
      reviewed_at: null,
      created_at: "2026-12-01 09:00:00",
      updated_at: "2026-12-01 09:05:00",
    });
    expect(
      BookingModel.toSafeBooking({
        ...safe,
        reviewed_by: "3",
        reviewed_at: "2026-12-02 10:00:00",
      }).reviewed_by,
    ).toBe(3);
    expect(BookingModel.toSafeBooking(null)).toBeNull();
  });
});
