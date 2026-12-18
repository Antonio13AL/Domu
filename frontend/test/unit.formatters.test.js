import { describe, expect, it } from "vitest";
import {
  formatDate,
  formatDateTime,
  formatTime,
  getIssueCategoryLabel,
  getIssueStatusLabel,
  getPriorityLabel,
  getRelativeTimeLabel,
  getRoleLabel,
  todayIso,
} from "../src/utils/formatters.js";
import {
  ISSUE_MAX_TITLE,
  validateIssueForm,
} from "../src/utils/validators.js";

/**
 * Formateadores de presentación y validación del alta.
 * Sin red ni DOM: solo funciones puras.
 */

describe("formatters y validadores (unitario)", () => {
  it("formatea fechas y etiquetas y valida el alta de incidencia", () => {
    // Fechas y horas.
    expect(formatDate("2026-12-01T10:00:00")).toBe("01/12/2026");
    expect(formatTime("2026-12-01T10:30:00")).toBe("10:30");
    expect(formatDateTime("2026-12-01T10:30:00")).toBe("01/12/2026 10:30");
    expect(formatDate("no-es-fecha")).toBeNull();
    expect(todayIso()).toMatch(/^\d{4}-\d{2}-\d{2}$/);

    // Etiquetas de dominio en español.
    expect(getIssueStatusLabel("PENDING")).toBe("Pendiente");
    expect(getIssueStatusLabel("IN_PROGRESS")).toBe("En curso");
    expect(getPriorityLabel("URGENT")).toBe("Urgente");
    expect(getIssueCategoryLabel("ELEVATOR")).toBe("Ascensor");
    expect(getRoleLabel("PRESIDENT")).toBe("Presidente");

    // Tiempo relativo.
    const haceTresHoras = new Date(Date.now() - 3 * 60 * 60 * 1000);
    expect(getRelativeTimeLabel(haceTresHoras)).toMatch(/hace 3 horas/);
    expect(getRelativeTimeLabel("fecha-invalida")).toBe("");

    // Validación del alta.
    expect(validateIssueForm({ title: "", description: "" })).toEqual({
      title: "El título es obligatorio.",
      description: "La descripción es obligatoria.",
    });
    expect(
      validateIssueForm({ title: "Fuga", description: "Texto válido" }),
    ).toEqual({});
    const demasiado = "x".repeat(ISSUE_MAX_TITLE + 1);
    expect(
      validateIssueForm({ title: demasiado, description: "ok" }).title,
    ).toContain(String(ISSUE_MAX_TITLE));
  });
});
