// Modelo de comunidad — validación de entrada.

/** Formato mínimo de código postal admitido (4-10 dígitos). */
const POSTAL_CODE_PATTERN = /^\d{4,10}$/;

/** Código de invitación: 4-12 caracteres alfanuméricos. */
const INVITE_CODE_PATTERN = /^[A-Za-z0-9]{4,12}$/;

/** Longitudes máximas de las columnas de `communities`. */
const MAX_LENGTHS = Object.freeze({
  name: 150,
  address: 255,
  city: 100,
  postal_code: 10,
  invite_code: 12,
  housing: 50,
});

/**
   * Su propósito es: lista blanca de ordenación del listado de comunidades.
 * @type {Readonly<string[]>}
 */
export const COMMUNITY_SORT_FIELDS = Object.freeze([
  "name",
  "city",
  "created_at",
]);

/**
   * Su propósito es: lista blanca de ordenación del listado de miembros.
 * @type {Readonly<string[]>}
 */
export const MEMBER_SORT_FIELDS = Object.freeze([
  "name",
  "surname",
  "role",
  "created_at",
]);

/**
   * Su propósito es: campos que `POST /communities` acepta recibir.
 * @type {Readonly<string[]>}
 */
export const COMMUNITY_CREATE_FIELDS = Object.freeze([
  "name",
  "address",
  "city",
  "postal_code",
  "invite_code",
]);

/**
   * Su propósito son los campos que `PATCH /communities/:communityId` acepta modificar.
 * @type {Readonly<string[]>}
 */
export const COMMUNITY_UPDATABLE_FIELDS = Object.freeze([
  "name",
  "address",
  "city",
  "postal_code",
  "unit_count",
]);

/**
   * Tiene el propósito de comprobar que el cuerpo es un objeto JSON simple.
 * @param {unknown} value - Valor a comprobar.
 * @returns {boolean} `true` si es un objeto no nulo no-array.
 */
function isPlainObject(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
   * Tiene el propósito de acumular en `errors` los campos no permitidos.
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
   * Tiene el propósito de validar un campo de texto obligatorio con su longitud máxima de columna.
 * @param {object} body - Cuerpo de la petición.
 * @param {string} field - Nombre del campo (`snake_case`).
 * @param {string} label - Etiqueta para el mensaje.
 * @param {string[]} errors - Acumulador de errores.
 * @returns {void}
 */
function checkText(body, field, label, errors) {
  const value = body[field];
  if (typeof value !== "string" || value.trim().length === 0) {
    errors.push(`El ${label} es obligatorio.`);
  } else if (value.trim().length > MAX_LENGTHS[field]) {
    errors.push(`El ${label} no puede superar los ${MAX_LENGTHS[field]} caracteres.`);
  }
}

export class CommunityModel {
  /**
   * Tiene el propósito de validar `POST /communities`.
   * @param {object} data - Cuerpo de la petición.
   * @returns {string[]} - vacío si es válido.
   */
  static validateCreate(data) {
    const body = isPlainObject(data) ? data : {};
    const errors = [];

    checkText(body, "name", "nombre", errors);
    checkText(body, "address", "dirección", errors);
    checkText(body, "city", "ciudad", errors);
    checkText(body, "postal_code", "código postal", errors);

    if (
      typeof body.postal_code === "string" &&
      body.postal_code.trim().length > 0 &&
      !POSTAL_CODE_PATTERN.test(body.postal_code.trim())
    ) {
      errors.push("El código postal debe contener entre 4 y 10 dígitos.");
    }

    if (
      body.invite_code !== undefined &&
      body.invite_code !== null &&
      body.invite_code !== ""
    ) {
      if (
        typeof body.invite_code !== "string" ||
        !INVITE_CODE_PATTERN.test(body.invite_code.trim())
      ) {
        errors.push(
          `El código de invitación debe tener entre 4 y ${MAX_LENGTHS.invite_code} caracteres alfanuméricos.`,
        );
      }
    }

    pushUnknownFields(body, COMMUNITY_CREATE_FIELDS, errors);

    return errors;
  }

  /**
   * Tiene el propósito de validar `PATCH /communities/:communityId`.
   * @param {object} data - Cuerpo de la petición.
   * @returns {string[]} - vacío si es válido.
   */
  static validateUpdate(data) {
    const body = isPlainObject(data) ? data : {};
    const errors = [];

    if (Object.keys(body).length === 0) {
      errors.push("Debe indicar al menos un campo para actualizar.");
      return errors;
    }

    pushUnknownFields(body, COMMUNITY_UPDATABLE_FIELDS, errors);

    if ("name" in body) checkText(body, "name", "nombre", errors);
    if ("address" in body) checkText(body, "address", "dirección", errors);
    if ("city" in body) checkText(body, "city", "ciudad", errors);

    if ("postal_code" in body) {
      checkText(body, "postal_code", "código postal", errors);
      if (
        typeof body.postal_code === "string" &&
        body.postal_code.trim().length > 0 &&
        !POSTAL_CODE_PATTERN.test(body.postal_code.trim())
      ) {
        errors.push("El código postal debe contener entre 4 y 10 dígitos.");
      }
    }

    // Nº de unidades: entero ≥1 (o `null` = no informado). El
    // frontend envía un número JSON.
    if ("unit_count" in body) {
      const raw = body.unit_count;
      if (raw !== null && (!Number.isInteger(raw) || raw < 1 || raw > 99999)) {
        errors.push("El número de unidades debe ser un entero entre 1 y 99999 (o null).");
      }
    }

    return errors;
  }

  /**
   * Tiene el propósito de validar `PATCH /communities/:communityId/status`.
   * @param {object} data - Cuerpo de la petición.
   * @returns {string[]} - vacío si es válido.
   */
  static validateStatusChange(data) {
    const body = isPlainObject(data) ? data : {};
    const errors = [];

    pushUnknownFields(body, ["is_active"], errors);

    if (typeof body.is_active !== "boolean") {
      errors.push("El campo is_active debe ser true o false.");
    }

    return errors;
  }

  /**
   * Tiene el propósito de validar `POST /communities/:communityId/invite-code`.
   * @param {object} data - Cuerpo de la petición.
   * @returns {string[]} - vacío si es válido.
   */
  static validateInviteRotation(data) {
    const body = isPlainObject(data) ? data : {};
    const errors = [];

    if (Object.keys(body).length === 0) {
      return errors;
    }

    pushUnknownFields(body, ["invite_code"], errors);

    if ("invite_code" in body) {
      if (
        typeof body.invite_code !== "string" ||
        !INVITE_CODE_PATTERN.test(body.invite_code.trim())
      ) {
        errors.push(
          `El código de invitación debe tener entre 4 y ${MAX_LENGTHS.invite_code} caracteres alfanuméricos.`,
        );
      }
    }

    return errors;
  }

  /**
   * Tiene el propósito de validar `POST /communities/:communityId/members`.
   * @param {object} data - Cuerpo de la petición.
   * @returns {string[]} - vacío si es válido.
   */
  static validateMemberLink(data) {
    const body = isPlainObject(data) ? data : {};
    const errors = [];

    pushUnknownFields(body, ["id_user", "housing"], errors);

    if (!Number.isSafeInteger(body.id_user) || body.id_user < 1) {
      errors.push("El identificador de usuario es obligatorio y debe ser un número positivo.");
    }

    if (body.housing !== undefined && body.housing !== null && body.housing !== "") {
      if (typeof body.housing !== "string") {
        errors.push("La vivienda debe ser texto o null.");
      } else if (body.housing.length > MAX_LENGTHS.housing) {
        errors.push(`La vivienda no puede superar los ${MAX_LENGTHS.housing} caracteres.`);
      }
    }

    return errors;
  }

  /**
   * Tiene el propósito de validar `PATCH /communities/:communityId/members/:userId`.
   * @param {object} data - Cuerpo de la petición.
   * @returns {string[]} - vacío si es válido.
   */
  static validateMemberUpdate(data) {
    const body = isPlainObject(data) ? data : {};
    const errors = [];

    if (Object.keys(body).length === 0) {
      errors.push("Debe indicar al menos un campo para actualizar.");
      return errors;
    }

    pushUnknownFields(body, ["housing"], errors);

    if (
      "housing" in body &&
      body.housing !== null &&
      body.housing !== "" &&
      typeof body.housing === "string" &&
      body.housing.length > MAX_LENGTHS.housing
    ) {
      errors.push(`La vivienda no puede superar los ${MAX_LENGTHS.housing} caracteres.`);
    }

    return errors;
  }

  /**
   * Tiene el propósito de proyectar una fila de `communities` a la forma que se devuelve al cliente.
   * @param {object} row - Fila con las columnas de comunidad.
   * @returns {object | null} Comunidad segura o `null`.
   */
  static toSafeCommunity(row) {
    if (!row) {
      return null;
    }

    const community = {
      id_community: row.id_community,
      name: row.name,
      address: row.address,
      city: row.city,
      postal_code: row.postal_code,
      unit_count: row.unit_count ?? null,
    };

    if ("invite_code" in row) {
      community.invite_code = row.invite_code;
    }
    if ("is_active" in row) {
      community.is_active = row.is_active === 1 || row.is_active === true;
    }
    if ("created_at" in row) {
      community.created_at = row.created_at;
    }
    if ("updated_at" in row) {
      community.updated_at = row.updated_at;
    }

    return community;
  }
}
