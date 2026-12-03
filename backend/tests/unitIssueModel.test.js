// =============================================================
// Tests unitarios de `src/models/Issue.js`.
// =============================================================
//
// Nivel: unitario — validación de alta, edición y cambio de estado
// de incidencias, más la máquina de transiciones y la proyección
// segura. Sin Express ni MySQL.
// =============================================================

import { describe, expect, it } from "vitest";

import {
  ISSUE_TRANSITIONS,
  ISSUE_WRITABLE_FIELDS,
  IssueModel,
} from "../src/models/Issue.js";

// Alta válida de referencia: título, descripción y los dos campos
// opcionales con valores de sus enums.
const CREATE_VALIDO = {
  title: "Fuga en el portal",
  description: "El portal del bloque 2 tiene una fuga de agua continua.",
  category: "PLUMBING",
  priority: "HIGH",
};

// Reglas de alta de incidencias: obligatorios, longitudes, enums y lista
// blanca de campos escribibles.
describe("Issue — validateCreate", () => {
  // Mínima sin categoría ni prioridad (opcionales) y `category: null`
  // anulable: la alta básica debe poder crearse igual.
  it("acepta el alta completa y también la mínima (categoría y prioridad opcionales)", () => {
    expect(IssueModel.validateCreate(CREATE_VALIDO)).toEqual([]);
    expect(IssueModel.validateCreate({ title: "Gotera", description: "En el trastero" })).toEqual(
      [],
    );
    // `category: null` es anulable.
    expect(
      IssueModel.validateCreate({ ...CREATE_VALIDO, category: null }),
    ).toEqual([]);
  });

  // Los dos obligatorios fallan a la vez, cada uno con su literal: el
  // formulario puede pintar ambos errores de una.
  it("acumula título y descripción obligatorios cuando faltan", () => {
    const errors = IssueModel.validateCreate({});
    expect(errors).toContain("El título es obligatorio.");
    expect(errors).toContain("La descripción es obligatoria.");
  });

  // Límites exactos: 200 y 5000 caracteres pasan; 201 y 5001 no.
  it("respeta las longitudes máximas de título y descripción", () => {
    expect(
      IssueModel.validateCreate({ ...CREATE_VALIDO, title: "x".repeat(201) }),
    ).toContain("El título no puede superar los 200 caracteres.");
    expect(
      IssueModel.validateCreate({ ...CREATE_VALIDO, description: "y".repeat(5001) }),
    ).toContain("La descripción no puede superar los 5000 caracteres.");
  });

  // Los literales listan el enum completo: es lo que muestra el cliente
  // cuando llega una opción inválida.
  it("valida categoría y prioridad contra sus listas blancas", () => {
    expect(
      IssueModel.validateCreate({ ...CREATE_VALIDO, category: "RAINBOW" }),
    ).toContain(
      "La categoría debe ser una de: PLUMBING, ELECTRICAL, ELEVATOR, CLEANING, SECURITY, OTHER.",
    );
    expect(
      IssueModel.validateCreate({ ...CREATE_VALIDO, priority: "CRITICAL" }),
    ).toContain("La prioridad debe ser una de: LOW, MEDIUM, HIGH, URGENT.");
  });

  // Autor y ciclo de vida de la incidencia los fija el servidor: si el
  // cliente los manda en el alta, se rechaza con error.
  it("rechaza mass-assignment: status, id_user y resolved_at los decide el servidor", () => {
    const errors = IssueModel.validateCreate({
      ...CREATE_VALIDO,
      status: "RESOLVED",
      id_user: 99,
      resolved_at: "2026-12-03 10:00:00",
    });
    expect(errors).toContain('El campo "status" no está permitido.');
    expect(errors).toContain('El campo "id_user" no está permitido.');
    expect(errors).toContain('El campo "resolved_at" no está permitido.');
    expect(ISSUE_WRITABLE_FIELDS).toEqual(["title", "description", "category", "priority"]);
  });
});

// Edición y cambio de estado por separado: cada endpoint valida
// exactamente lo que debe poder tocar.
describe("Issue — validateUpdate y validateStatusChange", () => {
  // UPDATE vacío se rechaza; `status` solo cambia por validateStatusChange,
  // para no saltarse la máquina de transiciones.
  it("validateUpdate exige al menos un campo y prohíbe editar status", () => {
    expect(IssueModel.validateUpdate({})).toEqual([
      "Debe indicar al menos un campo para actualizar.",
    ]);
    expect(IssueModel.validateUpdate({ status: "RESOLVED" })).toContain(
      'El campo "status" no está permitido.',
    );
    expect(IssueModel.validateUpdate({ title: "Título corregido" })).toEqual([]);
  });

  // Solo el campo `status` con valores del enum: «CERRADA» (en español) o
  // `priority` se descartan.
  it("validateStatusChange admite únicamente status con un valor válido", () => {
    expect(IssueModel.validateStatusChange({})).toContain("Debe indicar el estado nuevo.");
    expect(IssueModel.validateStatusChange({ priority: "LOW" })).toContain(
      'El campo "priority" no está permitido.',
    );
    expect(IssueModel.validateStatusChange({ status: "CERRADA" })).toContain(
      "El estado debe ser uno de: PENDING, IN_PROGRESS, RESOLVED, REJECTED.",
    );
    expect(IssueModel.validateStatusChange({ status: "IN_PROGRESS" })).toEqual([]);
  });
});

// Máquina de estados y proyección segura de la incidencia.
describe("Issue — transiciones y proyección segura", () => {
  // Desde PENDING no se va directo a RESOLVED (hay que pasar por
  // IN_PROGRESS) y RESOLVED/REJECTED son estados finales sin salida.
  it("la máquina de transiciones congela los estados y marca finales a RESOLVED y REJECTED", () => {
    expect(Object.isFrozen(ISSUE_TRANSITIONS)).toBe(true);
    expect(ISSUE_TRANSITIONS.PENDING).toEqual(["IN_PROGRESS", "REJECTED"]);
    expect(ISSUE_TRANSITIONS.IN_PROGRESS).toEqual(["RESOLVED", "REJECTED"]);
    expect(ISSUE_TRANSITIONS.RESOLVED).toEqual([]);
    expect(ISSUE_TRANSITIONS.REJECTED).toEqual([]);
  });

  // Lista exacta de columnas y password_hash inyectado en la fila de
  // prueba: si la proyección lo filtrara, habría fuga.
  it("toSafeIssue proyecta las columnas esperadas y devuelve null si no hay fila", () => {
    const row = {
      id_issue: 1,
      id_community: 1,
      id_user: 2,
      title: "Fuga",
      description: "Texto",
      category: "PLUMBING",
      priority: "HIGH",
      status: "PENDING",
      resolved_at: null,
      created_at: "2026-11-11 10:00:00",
      updated_at: "2026-11-11 10:00:00",
      password_hash: "no-debería-estar",
    };

    const safe = IssueModel.toSafeIssue(row);

    expect(Object.keys(safe).sort()).toEqual([
      "category",
      "created_at",
      "description",
      "id_community",
      "id_issue",
      "id_user",
      "priority",
      "resolved_at",
      "status",
      "title",
      "updated_at",
    ]);
    expect(safe).not.toHaveProperty("password_hash");
    expect(IssueModel.toSafeIssue(null)).toBeNull();
  });
});
