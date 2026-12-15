// Modelo de incidencia

import {
  isIssueCategory,
  isIssuePriority,
  isIssueStatus,
  ISSUE_CATEGORY_VALUES,
  ISSUE_PRIORITY_VALUES,
  ISSUE_STATUS_VALUES,
} from "../enums/State.js";

/** Longitudes máximas de las columnas de texto (`issues` + `issue_updates`). */
const MAX_LENGTHS = Object.freeze({
  title: 200,
  description: 5000,
  location: 100,
  assigned_technician: 100,
  comment: 500,
});

/**
   * Lista blanca de ordenación del listado de incidencias (`parseSort` la exige como array).
 * @type {Readonly<string[]>}
 */
export const ISSUE_SORT_FIELDS = Object.freeze([
  "created_at",
  "updated_at",
  "title",
  "priority",
  "status",
]);

/**
   * Campos que el alta y la edición admiten.
 * @type {Readonly<string[]>}
 */
export const ISSUE_WRITABLE_FIELDS = Object.freeze([
  "title",
  "description",
  "category",
  "priority",
  "location",
  "assigned_technician",
]);

/**
   * Único campo que admite `PATCH /issues/:issueId/assign`.
 * @type {Readonly<string[]>}
 */
export const ISSUE_ASSIGN_FIELDS = Object.freeze(["assigned_technician"]);

/**
   * Único campo que admite el alta de historial (`POST /issues/:issueId/updates`).
 * @type {Readonly<string[]>}
 */
export const ISSUE_UPDATE_WRITABLE_FIELDS = Object.freeze(["comment"]);

/**
   * Máquina de transiciones de estado.
 * @type {Readonly<Record<string, readonly string[]>>}
 */
export const ISSUE_TRANSITIONS = Object.freeze({
  PENDING: Object.freeze(["IN_PROGRESS", "REJECTED"]),
  IN_PROGRESS: Object.freeze(["RESOLVED", "REJECTED"]),
  RESOLVED: Object.freeze([]),
  REJECTED: Object.freeze([]),
});

/** ¿Es un objeto plano (no un array, no `null`)? */
function isPlainObject(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
   * Valida `title` (obligatorio y con longitud máxima).
 * @param {unknown} raw - Valor recibido.
 * @param {string[]} errors - Acumulador de errores.
 */
function validateTitle(raw, errors) {
  if (typeof raw !== "string" || raw.trim() === "") {
    errors.push("El título es obligatorio.");
    return;
  }
  if (raw.trim().length > MAX_LENGTHS.title) {
    errors.push(`El título no puede superar los ${MAX_LENGTHS.title} caracteres.`);
  }
}

/**
   * Valida `description` (obligatoria y con longitud máxima).
 * @param {unknown} raw - Valor recibido.
 * @param {string[]} errors - Acumulador de errores.
 */
function validateDescription(raw, errors) {
  if (typeof raw !== "string" || raw.trim() === "") {
    errors.push("La descripción es obligatoria.");
    return;
  }
  if (raw.trim().length > MAX_LENGTHS.description) {
    errors.push(`La descripción no puede superar los ${MAX_LENGTHS.description} caracteres.`);
  }
}

/**
   * Valida `category` (opcional y anulable).
 * @param {unknown} raw - Valor recibido.
 * @param {string[]} errors - Acumulador de errores.
 */
function validateCategory(raw, errors) {
  if (raw === undefined || raw === null) return;
  if (!isIssueCategory(raw)) {
    errors.push(`La categoría debe ser una de: ${ISSUE_CATEGORY_VALUES.join(", ")}.`);
  }
}

/**
   * Valida `priority` (opcional; el alta aplica `MEDIUM`).
 * @param {unknown} raw - Valor recibido.
 * @param {string[]} errors - Acumulador de errores.
 */
function validatePriority(raw, errors) {
  if (raw === undefined) return;
  if (!isIssuePriority(raw)) {
    errors.push(`La prioridad debe ser una de: ${ISSUE_PRIORITY_VALUES.join(", ")}.`);
  }
}

/**
   * Valida un campo de texto opcional y anulable (`location` y `assigned_technician`): si no viene, no se toca; si viene, debe ser texto de como mucho `max` caracteres tras recortar.
 * @param {unknown} raw - Valor recibido.
 * @param {string[]} errors - Acumulador de errores.
 * @param {string} label - Nombre del campo para el mensaje.
 * @param {number} max - Longitud máxima tras recortar.
 */
function validateOptionalText(raw, errors, label, max) {
  if (raw === undefined || raw === null) return;
  if (typeof raw !== "string") {
    errors.push(`El campo "${label}" debe ser texto.`);
    return;
  }
  if (raw.trim().length > max) {
    errors.push(`El campo "${label}" no puede superar los ${max} caracteres.`);
  }
}

export class IssueModel {
  /**
   * Validar el cuerpo de `POST /issues/communities/:communityId`.
   * @param {unknown} data - `req.body`.
   * @returns {string[]} Errores en español (vacío si es válido).
   */
  static validateCreate(data) {
    const body = isPlainObject(data) ? data : {};
    const errors = [];

    for (const key of Object.keys(body)) {
      if (body[key] === undefined) continue;
      if (!ISSUE_WRITABLE_FIELDS.includes(key)) {
        errors.push(`El campo "${key}" no está permitido.`);
      }
    }

    validateTitle(body.title, errors);
    validateDescription(body.description, errors);
    validateCategory(body.category, errors);
    validatePriority(body.priority, errors);
    validateOptionalText(body.location, errors, "location", MAX_LENGTHS.location);
    validateOptionalText(
      body.assigned_technician,
      errors,
      "assigned_technician",
      MAX_LENGTHS.assigned_technician,
    );

    return errors;
  }

  /**
   * Validar el cuerpo de `PATCH /issues/:issueId`.
   * @param {unknown} data - `req.body`.
   * @returns {string[]} Errores en español (vacío si es válido).
   */
  static validateUpdate(data) {
    const body = isPlainObject(data) ? data : {};
    const present = Object.keys(body).filter((key) => body[key] !== undefined);

    if (present.length === 0) {
      return ["Debe indicar al menos un campo para actualizar."];
    }

    const errors = [];

    for (const key of present) {
      if (!ISSUE_WRITABLE_FIELDS.includes(key)) {
        errors.push(`El campo "${key}" no está permitido.`);
      }
    }

    if (present.includes("title")) validateTitle(body.title, errors);
    if (present.includes("description")) validateDescription(body.description, errors);
    if (present.includes("category")) validateCategory(body.category, errors);
    if (present.includes("priority")) validatePriority(body.priority, errors);
    if (present.includes("location")) {
      validateOptionalText(body.location, errors, "location", MAX_LENGTHS.location);
    }
    if (present.includes("assigned_technician")) {
      validateOptionalText(
        body.assigned_technician,
        errors,
        "assigned_technician",
        MAX_LENGTHS.assigned_technician,
      );
    }

    return errors;
  }

  /**
   * Validar el cuerpo de `PATCH /issues/:issueId/status`.
   * @param {unknown} data - `req.body`.
   * @returns {string[]} Errores en español (vacío si es válido).
   */
  static validateStatusChange(data) {
    const body = isPlainObject(data) ? data : {};
    const present = Object.keys(body).filter((key) => body[key] !== undefined);
    const errors = [];

    if (present.length === 0) {
      errors.push("Debe indicar el estado nuevo.");
    }

    for (const key of present) {
      if (key !== "status") {
        errors.push(`El campo "${key}" no está permitido.`);
      }
    }

    if (body.status !== undefined && !isIssueStatus(body.status)) {
      errors.push(`El estado debe ser uno de: ${ISSUE_STATUS_VALUES.join(", ")}.`);
    }

    return errors;
  }

  /**
   * Validar el cuerpo de `PATCH /issues/:issueId/assign`.
   * @param {unknown} data - `req.body`.
   * @returns {string[]} Errores en español (vacío si es válido).
   */
  static validateAssign(data) {
    const body = isPlainObject(data) ? data : {};
    const errors = [];

    for (const key of Object.keys(body)) {
      if (body[key] === undefined) continue;
      if (!ISSUE_ASSIGN_FIELDS.includes(key)) {
        errors.push(`El campo "${key}" no está permitido.`);
      }
    }

    if (!("assigned_technician" in body) || body.assigned_technician === undefined) {
      errors.push("Debe indicar el técnico (o `null` para quitarlo).");
      return errors;
    }

    const raw = body.assigned_technician;
    if (raw === null) return errors;
    if (typeof raw !== "string" || raw.trim() === "") {
      errors.push("El técnico debe ser texto no vacío o `null`.");
      return errors;
    }
    if (raw.trim().length > MAX_LENGTHS.assigned_technician) {
      errors.push(
        `El técnico no puede superar los ${MAX_LENGTHS.assigned_technician} caracteres.`,
      );
    }

    return errors;
  }

  /**
   * Validar el cuerpo de `POST /issues/:issueId/updates`.
   * @param {unknown} data - `req.body`.
   * @returns {string[]} Errores en español (vacío si es válido).
   */
  static validateCreateUpdate(data) {
    const body = isPlainObject(data) ? data : {};
    const errors = [];

    for (const key of Object.keys(body)) {
      if (body[key] === undefined) continue;
      if (!ISSUE_UPDATE_WRITABLE_FIELDS.includes(key)) {
        errors.push(`El campo "${key}" no está permitido.`);
      }
    }

    const raw = body.comment;
    if (typeof raw !== "string" || raw.trim() === "") {
      errors.push("El comentario es obligatorio.");
    } else if (raw.trim().length > MAX_LENGTHS.comment) {
      errors.push(`El comentario no puede superar los ${MAX_LENGTHS.comment} caracteres.`);
    }

    return errors;
  }

  /**
   * Proyectar la fila de `issues` a la forma que sale por la API.
   * @param {null | object} row - Fila de la base de datos.
   * @returns {null | object} Incidencia en `snake_case`.
   */
  static toSafeIssue(row) {
    if (!row) return null;

    return {
      id_issue: row.id_issue,
      id_community: row.id_community,
      id_user: row.id_user,
      title: row.title,
      description: row.description,
      category: row.category,
      location: row.location,
      priority: row.priority,
      status: row.status,
      assigned_technician: row.assigned_technician,
      resolved_at: row.resolved_at,
      created_at: row.created_at,
      updated_at: row.updated_at,
    };
  }

  /**
   * Proyectar una fila de `issue_updates` (con el autor resuelto por el `JOIN` del repositorio) a la forma que sale por la API.
   * @param {null | object} row - Fila de la base de datos.
   * @returns {null | object} Actualización en `snake_case`.
   */
  static toSafeIssueUpdate(row) {
    if (!row) return null;

    return {
      id_issue_update: row.id_issue_update,
      id_issue: row.id_issue,
      id_user: row.id_user,
      comment: row.comment,
      author_name: row.author_name,
      author_surname: row.author_surname,
      created_at: row.created_at,
    };
  }
}
