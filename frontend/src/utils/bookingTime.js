import { todayIso } from "./formatters.js";

/**
 * Utilidades de reloj para las reservas (listado y edición).
 */

/**
 * Minutos desde medianoche de una cadena `HH:mm[:ss]`.
 *
 * @param {string} value - Hora de la reserva.
 * @returns {number} Minutos (0 si no es reconocible).
 */
export function hoursToMinutes(value) {
  const [hours, minutes] = String(value ?? "").split(":").map(Number);
  return Number.isNaN(hours) || Number.isNaN(minutes)
    ? 0
    : hours * 60 + minutes;
}

/**
 * ¿La reserva ya ha empezado antes de la fecha/hora actuales?
 *
 * @param {{booking_date: string, start_time: string}} row - Fila de la reserva.
 * @returns {boolean} `true` si la franja de inicio ya venció.
 */
export function hasStarted(row) {
  const today = todayIso();
  if (typeof row.booking_date !== "string") return false;
  if (row.booking_date < today) return true;
  if (row.booking_date > today) return false;
  const now = new Date();
  return (
    hoursToMinutes(row.start_time) <= now.getHours() * 60 + now.getMinutes()
  );
}
