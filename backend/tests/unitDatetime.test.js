// =============================================================
// Tests unitarios de `src/utils/datetime.js`.
// =============================================================
//
// Nivel: unitario — normalización de fechas, horas y marcas
// datetime que usan reuniones, votaciones y reservas. Todas las
// comparaciones se anclan a fechas fijas para no depender del reloj.
// =============================================================

import { describe, expect, it } from "vitest";

import {
  currentTimestamp,
  formatDate,
  formatTime,
  isValidCalendarDate,
  isValidWindow,
  normalizeDate,
  normalizeDateTime,
  normalizeTime,
  toComparableDateTime,
  toUtcString,
} from "../src/utils/datetime.js";

// Comprobación de calendario real antes de que cualquier fecha llegue a
// MySQL: nada de formatos distintos de ISO ni de fechas imposibles.
describe("datetime — fechas de calendario", () => {
  // 2028-02-29 solo pasa si el año bisiesto se calcula bien; el resto
  // debe caer aunque la fecha parezca razonable.
  it("isValidCalendarDate acepta fechas reales y descarta imposibles o mal formadas", () => {
    expect(isValidCalendarDate("2026-12-03")).toBe(true);
    expect(isValidCalendarDate("2028-02-29")).toBe(true); // bisiesto
    expect(isValidCalendarDate("2026-02-30")).toBe(false); // día inexistente
    expect(isValidCalendarDate("2026-13-01")).toBe(false); // mes inexistente
    expect(isValidCalendarDate("03/12/2026")).toBe(false); // otro formato
  });

  // Recorta espacios y devuelve null ante no-string: el null evita que un
  // 20261203 numérico se cuelque en consultas de rango.
  it("normalizeDate devuelve el texto recortado o null si no es válida", () => {
    expect(normalizeDate("  2026-12-03 ")).toBe("2026-12-03");
    expect(normalizeDate("2026-02-30")).toBeNull();
    expect(normalizeDate(20261203)).toBeNull(); // no string
    expect(normalizeDate(null)).toBeNull();
  });
});

// Horas de reservas y reuniones: todo acaba en HH:mm:ss con dos dígitos, o null.
describe("datetime — horas", () => {
  // «09:30» → «09:30:00» fija el formato de columna TIME; 24:00, 09:60 y
  // «9:30» sin cero inicial se descartan en lugar de producir horas imposibles.
  it("normalizeTime rellena segundos y rechaza rangos fuera de 00:00-23:59:59", () => {
    expect(normalizeTime("09:30")).toBe("09:30:00");
    expect(normalizeTime(" 09:30:15 ")).toBe("09:30:15");
    expect(normalizeTime("24:00")).toBeNull();
    expect(normalizeTime("09:60")).toBeNull();
    expect(normalizeTime("9:30")).toBeNull(); // dos dígitos obligatorios
    expect(normalizeTime("09:30:60")).toBeNull();
  });
});

// Fechas con y sin zona: la salida es siempre «YYYY-MM-DD HH:mm:ss» en UTC
// para poder comparar en SQL con orden lexicográfico.
describe("datetime — datetime", () => {
  // Tanto el separador T como el espacio se aceptan a la entrada, pero la
  // marca normalizada siempre lleva los segundos.
  it("normalizeDateTime sin zona conserva la marca literal (con T o con espacio)", () => {
    expect(normalizeDateTime("2026-12-03 18:30")).toBe("2026-12-03 18:30:00");
    expect(normalizeDateTime("2026-12-03T18:30:00")).toBe("2026-12-03 18:30:00");
    expect(normalizeDateTime("2026-12-03 18:30:15")).toBe("2026-12-03 18:30:15");
  });

  // +02:00 se convierte a UTC (10:00 → 08:00): si fallara, las reuniones
  // se guardarían desfasadas según la zona del que envía la petición.
  it("normalizeDateTime con zona la convierte a UTC y valida fecha y hora", () => {
    expect(normalizeDateTime("2026-12-03T10:00:00Z")).toBe("2026-12-03 10:00:00");
    expect(normalizeDateTime("2026-12-03 10:00:00+02:00")).toBe("2026-12-03 08:00:00");
    expect(normalizeDateTime("2026-02-30 10:00:00")).toBeNull(); // fecha imposible
    expect(normalizeDateTime("2026-12-03 25:00:00")).toBeNull(); // hora imposible
    expect(normalizeDateTime("03-12-2026 10:00")).toBeNull();
    expect(normalizeDateTime(null)).toBeNull();
  });

  // Formato único para comparar Date y texto entre sí; lo no interpretable
  // acaba en null, nunca en Invalid Date.
  it("toComparableDateTime normaliza Date y textos, y deja null en null/undefined", () => {
    expect(toComparableDateTime(new Date(Date.UTC(2026, 11, 3, 9, 30)))).toBe(
      "2026-12-03 09:30:00",
    );
    expect(toComparableDateTime("2026-12-03 09:30")).toBe("2026-12-03 09:30:00");
    expect(toComparableDateTime("no-es-fecha")).toBeNull();
    expect(toComparableDateTime(null)).toBeNull();
    expect(toComparableDateTime(undefined)).toBeNull();
  });

  // Apertura estrictamente anterior al cierre (iguales no valen); sin datos
  // comparables devuelve true para no bloquear el alta con basura.
  it("isValidWindow exige apertura < cierre y devuelve true si no puede comparar", () => {
    expect(isValidWindow("2026-12-03 10:00", "2026-12-03 11:00")).toBe(true);
    expect(isValidWindow("2026-12-03 11:00", "2026-12-03 10:00")).toBe(false);
    expect(isValidWindow("2026-12-03 10:00", "2026-12-03 10:00")).toBe(false); // iguales
    expect(isValidWindow("garbage", "2026-12-03 10:00")).toBe(true); // sin datos que comparar
  });
});

// Salida hacia la API y la BD: marcas de 19 caracteres, el formato exacto
// de datetime de MySQL.
describe("datetime — formato de salida", () => {
  // formatDate recorta a la parte de fecha; formatTime solo normaliza horas
  // y deja el texto libre tal cual (no es su competencia).
  it("formatDate recorta a YYYY-MM-DD y formatTime rellena segundos", () => {
    expect(formatDate(new Date(Date.UTC(2026, 11, 3)))).toBe("2026-12-03");
    expect(formatDate("2026-12-03 18:30:00")).toBe("2026-12-03");
    expect(formatDate(null)).toBeNull();
    expect(formatTime("09:30")).toBe("09:30:00");
    expect(formatTime(new Date(Date.UTC(2026, 11, 3, 9, 30, 5)))).toBe("09:30:05");
    expect(formatTime(null)).toBeNull();
    expect(formatTime("texto libre")).toBe("texto libre");
  });

  // El patrón ancla las 19 posiciones: si currentTimestamp emitiera otro
  // formato, la aserción fallaría aunque la fecha pareciera correcta.
  it("toUtcString y currentTimestamp emiten marcas de 19 caracteres", () => {
    expect(toUtcString(new Date(Date.UTC(2026, 11, 3, 9, 30, 15)))).toBe(
      "2026-12-03 09:30:15",
    );
    expect(currentTimestamp()).toMatch(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/);
  });
});
