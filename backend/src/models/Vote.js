// Modelo de votaciones — validación de entrada.

import { isVoteOption, isVoteStatus } from "../enums/State.js";
import { normalizeDateTime } from "../utils/datetime.js";

/** Longitudes máximas de las columnas del bloque votaciones. */
const MAX_LENGTHS = Object.freeze({
  title: 200,
  text: 65535,
});

/**
   * Lista blanca de ordenación del listado de votaciones.
 * @type {Readonly<string[]>}
 */
export const VOTE_SORT_FIELDS = Object.freeze(["created_at", "title", "status"]);

/**
   * Campos de `POST /votes/meetings/:meetingId`.
 * @type {Readonly<string[]>}
 */
export const VOTE_CREATE_FIELDS = Object.freeze([
  "title",
  "description",
  "opens_at",
  "closes_at",
]);

/**
   * Campos de `PATCH /votes/:voteId` (solo en `DRAFT`).
 * @type {Readonly<string[]>}
 */
export const VOTE_UPDATABLE_FIELDS = Object.freeze([
  "title",
  "description",
  "opens_at",
  "closes_at",
]);

/**
   * Comprobar que el cuerpo es un objeto JSON simple.
 * @param {unknown} value - Valor a comprobar.
 * @returns {boolean} `true` si es un objeto no nulo no-array.
 */
function isPlainObject(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
   * Acumular en `errors` los campos no permitidos.
 * @param {object} body - Cuerpo ya comprobado.
 * @param {readonly string[]} allowed - Campos permitidos.
 * @param {string[]} errors - Acumulador de errores.
 * @returns {void}
 */
function pushUnknownFields(body, allowed, errors) {
  for (const key of Object.keys(body)) {
    if (!allowed.includes(key)) {
      errors.push(`El campo "${key}" no está permitido.`);
    }
  }
}

/**
   * Validar un campo de texto opcional de tipo `TEXT`.
 * @param {unknown} value - Valor recibido.
 * @param {string} label - Nombre visible para el mensaje.
 * @param {string[]} errors - Acumulador de errores.
 * @returns {void}
 */
function validateOptionalText(value, label, errors) {
  if (value === undefined || value === null || value === "") return;

  if (typeof value !== "string") {
    errors.push(`El campo "${label}" debe ser texto.`);
  } else if (value.length > MAX_LENGTHS.text) {
    errors.push(`El campo "${label}" no puede superar los ${MAX_LENGTHS.text} caracteres.`);
  }
}

/**
   * Validar el título de la votación.
 * @param {unknown} value - Título recibido.
 * @param {string} label - Nombre visible para el mensaje.
 * @param {string[]} errors - Acumulador de errores.
 * @returns {void}
 */
function validateTitle(value, label, errors) {
  if (typeof value !== "string" || value.trim().length === 0) {
    errors.push(`El ${label} es obligatorio.`);
  } else if (value.trim().length > MAX_LENGTHS.title) {
    errors.push(`El ${label} no puede superar los ${MAX_LENGTHS.title} caracteres.`);
  }
}

/**
   * Validar que `opens_at` y `closes_at` lleguen juntos y en orden.
 * @param {object} body - Cuerpo ya comprobado.
 * @param {string[]} errors - Acumulador de errores.
 * @returns {void}
 */
function validateDateTimePair(body, errors) {
  const hasOpens = body.opens_at !== undefined;
  const hasCloses = body.closes_at !== undefined;

  if (hasOpens !== hasCloses) {
    errors.push("opens_at y closes_at deben indicarse juntos.");
    return;
  }
  if (!hasOpens && !hasCloses) return;

  if (body.opens_at !== null && body.opens_at !== "" && normalizeDateTime(body.opens_at) === null) {
    errors.push("opens_at no tiene un formato válido (YYYY-MM-DD HH:mm:ss).");
  }
  if (body.closes_at !== null && body.closes_at !== "" && normalizeDateTime(body.closes_at) === null) {
    errors.push("closes_at no tiene un formato válido (YYYY-MM-DD HH:mm:ss).");
  }

  const opensAt = normalizeDateTime(body.opens_at);
  const closesAt = normalizeDateTime(body.closes_at);
  if (opensAt !== null && closesAt !== null && !(opensAt < closesAt)) {
    errors.push("opens_at debe ser anterior a closes_at.");
  }
}

/**
   * Validar solo los campos de ventana presentes en un `PATCH`.
 * @param {object} body - Cuerpo ya comprobado.
 * @param {string[]} errors - Acumulador de errores.
 * @returns {void}
 */
function validateDateTimeFields(body, errors) {
  for (const field of ["opens_at", "closes_at"]) {
    const value = body[field];
    if (value === undefined || value === null || value === "") continue;
    if (normalizeDateTime(value) === null) {
      errors.push(`${field} no tiene un formato válido (YYYY-MM-DD HH:mm:ss).`);
    }
  }
}

export class VoteModel {
  /**
   * Validar `POST /votes/meetings/:meetingId`.
   * @param {object} data - Cuerpo de la petición.
   * @returns {string[]} Errores en español (vacío si es válido).
   */
  static validateVoteCreate(data) {
    const errors = [];
    const body = isPlainObject(data) ? data : {};

    pushUnknownFields(body, VOTE_CREATE_FIELDS, errors);

    validateTitle(body.title, "título", errors);
    validateOptionalText(body.description, "descripción", errors);
    validateDateTimePair(body, errors);

    return errors;
  }

  /**
   * Validar `PATCH /votes/:voteId` (solo en `DRAFT`).
   * @param {object} data - Cuerpo de la petición.
   * @returns {string[]} Errores en español (vacío si es válido).
   */
  static validateVoteUpdate(data) {
    const errors = [];
    const body = isPlainObject(data) ? data : {};

    pushUnknownFields(body, VOTE_UPDATABLE_FIELDS, errors);

    const present = VOTE_UPDATABLE_FIELDS.filter((field) => body[field] !== undefined);
    if (present.length === 0) {
      errors.push("Debe indicar al menos un campo a actualizar.");
      return errors;
    }

    if (body.title !== undefined) {
      validateTitle(body.title, "título", errors);
    }

    validateOptionalText(body.description, "descripción", errors);
    validateDateTimeFields(body, errors);

    return errors;
  }

  /**
   * Validar `PATCH /votes/:voteId/status`.
   * @param {object} data - Cuerpo de la petición.
   * @returns {string[]} Errores en español (vacío si es válido).
   */
  static validateVoteStatusChange(data) {
    const errors = [];
    const body = isPlainObject(data) ? data : {};

    pushUnknownFields(body, ["status"], errors);

    if (!isVoteStatus(body.status)) {
      errors.push("El estado de la votación debe ser DRAFT, OPEN o CLOSED.");
    }

    return errors;
  }

  /**
   * Validar `POST /votes/:voteId/responses`.
   * @param {object} data - Cuerpo de la petición.
   * @returns {string[]} Errores en español (vacío si es válido).
   */
  static validateVoteResponse(data) {
    const errors = [];
    const body = isPlainObject(data) ? data : {};

    pushUnknownFields(body, ["vote_option"], errors);

    if (!isVoteOption(body.vote_option)) {
      errors.push("La opción de voto debe ser AGREE, DISAGREE o NULL.");
    }

    return errors;
  }

  /**
   * Forma de respuesta de una votación.
   * @param {object} row - Fila de `votes`.
   * @returns {object} Votación segura.
   */
  static toSafeVote(row) {
    if (!row) return null;

    return {
      id_vote: Number(row.id_vote),
      id_meeting: Number(row.id_meeting),
      created_by: Number(row.created_by),
      title: row.title,
      description: row.description ?? null,
      status: row.status,
      opens_at: row.opens_at ?? null,
      closes_at: row.closes_at ?? null,
      created_at: row.created_at,
      updated_at: row.updated_at,
    };
  }

  /**
   * Forma de respuesta de un voto emitido.
   * @param {object} row - Fila de `vote_responses`.
   * @returns {object} Respuesta segura.
   */
  static toSafeResponse(row) {
    if (!row) return null;

    return {
      id_vote: Number(row.id_vote),
      id_user: Number(row.id_user),
      vote_option: row.vote_option,
      created_at: row.created_at,
    };
  }
}
