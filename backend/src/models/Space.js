// =============================================================
// Modelo de espacios comunes (catálogo de reservas)
// =============================================================
//
// Define los campos permitidos (anti mass-assignment) y las
// validaciones del catálogo, desacopladas de HTTP y de MySQL.
// Los identificadores van en inglés; los mensajes, en español.
// =============================================================

/** Campos admitidos en el alta de un espacio. */
export const SPACE_CREATE_FIELDS = Object.freeze([
  "name",
  "capacity",
  "equipment",
  "open_time",
  "close_time",
  "slot_minutes",
  "price",
  "deposit",
  "weekly_quota",
]);

/** Campos admitidos en la edición (`PATCH`) — mismos que el alta. */
export const SPACE_UPDATE_FIELDS = SPACE_CREATE_FIELDS;

/** Campos por los que puede ordenarse el listado (lista blanca). */
export const SPACE_SORTABLE = Object.freeze([
  "name",
  "price",
  "created_at",
]);

/** Longitud máxima de `name` (`VARCHAR(100)`). */
const MAX_NAME_LENGTH = 100;
/** Longitud máxima de `equipment` (`VARCHAR(255)`). */
const MAX_EQUIPMENT_LENGTH = 255;
/** Rango de `slot_minutes` (consistente con `chk_spaces_slot_minutes`). */
const SLOT_MIN_MINUTES = 15;
const SLOT_MAX_MINUTES = 720;
/** Patrón de hora `HH:MM` o `HH:MM:SS`. */
const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/;

/**
 * -----------------------------------------------------------------
 * La función es: pushUnknownFields
 * Rechaza campos fuera de la lista blanca (anti mass-assignment).
 * @param {object} body - Cuerpo recibido.
 * @param {readonly string[]} allowed - Campos permitidos.
 * @param {string[]} errors - Array de errores (se muta).
 * -----------------------------------------------------------------
 */
function pushUnknownFields(body, allowed, errors) {
  for (const key of Object.keys(body)) {
    if (!allowed.includes(key)) {
      errors.push(`El campo ${key} no está permitido.`);
    }
  }
}

/**
 * -----------------------------------------------------------------
 * La función es: toNumber
 * Convierte un valor numérico (number o string numérico) o devuelve
 * `null` si no es convertible.
 * @param {unknown} value - Valor recibido.
 * @returns {number|null}
 * -----------------------------------------------------------------
 */
function toNumber(value) {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim() !== "") {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return null;
}

/**
 * -----------------------------------------------------------------
 * La función es: validateCommonFields
 * Validaciones compartidas por el alta y la edición (todo el
 * catálogo salvo `name` y `capacity`, que exigen reglas propias).
 * @param {object} body - Cuerpo recibido.
 * @returns {string[]} Errores en español.
 * -----------------------------------------------------------------
 */
function validateCommonFields(body) {
  const errors = [];

  // Equipamiento opcional (nullable).
  if (Object.hasOwn(body, "equipment")) {
    const equipment = body.equipment;
    if (equipment !== null && equipment !== undefined) {
      if (typeof equipment !== "string" || equipment.length > MAX_EQUIPMENT_LENGTH) {
        errors.push(
          `El equipamiento debe ser un texto de máximo ${MAX_EQUIPMENT_LENGTH} caracteres.`,
        );
      }
    }
  }

  // Horario: `open_time` y `close_time` van juntos o no llegan; si
  // llegan, ambos con valor o ambos vacíos, y apertura < cierre
  // (consistente con `chk_spaces_hours`).
  const hasOpen = Object.hasOwn(body, "open_time");
  const hasClose = Object.hasOwn(body, "close_time");
  if (hasOpen !== hasClose) {
    errors.push("Debe indicar open_time y close_time a la vez (o ninguno de los dos).");
  } else if (hasOpen) {
    const open = SpaceModel.normalizeTime(body.open_time);
    const close = SpaceModel.normalizeTime(body.close_time);
    const oneEmpty = (open === null) !== (close === null);
    if (oneEmpty) {
      errors.push("Debe indicar ambos horarios o dejarlos vacíos.");
    } else if (open !== null) {
      if (!TIME_PATTERN.test(String(open)) || !TIME_PATTERN.test(String(close))) {
        errors.push("El horario debe tener formato HH:MM o HH:MM:SS.");
      } else if (open >= close) {
        errors.push("La hora de apertura debe ser anterior a la de cierre.");
      }
    }
  }

  // Duración del turno opcional (la BD aplica 60 por defecto).
  if (Object.hasOwn(body, "slot_minutes")) {
    const slot = body.slot_minutes;
    if (slot !== null && slot !== undefined) {
      if (!Number.isInteger(slot) || slot < SLOT_MIN_MINUTES || slot > SLOT_MAX_MINUTES) {
        errors.push(
          `La duración del turno debe ser un entero entre ${SLOT_MIN_MINUTES} y ${SLOT_MAX_MINUTES} minutos.`,
        );
      }
    } else {
      errors.push("La duración del turno no puede ser nula.");
    }
  }

  // Tarifa y fianza: números ≥0 (la BD es `NOT NULL`).
  for (const [field, label] of [
    ["price", "La tarifa"],
    ["deposit", "La fianza"],
  ]) {
    if (Object.hasOwn(body, field)) {
      const value = body[field];
      if (value === null || value === undefined) {
        errors.push(`${label} no puede ser nula.`);
      } else {
        const parsed = toNumber(value);
        if (parsed === null || parsed < 0 || parsed > 999999.99) {
          errors.push(`${label} debe ser un número entre 0 y 999999.99.`);
        }
      }
    }
  }

  // Cupo semanal: entero ≥1 o `null` (sin límite).
  if (Object.hasOwn(body, "weekly_quota")) {
    const quota = body.weekly_quota;
    if (quota !== null && quota !== undefined) {
      if (!Number.isInteger(quota) || quota < 1 || quota > 65535) {
        errors.push(
          "El cupo semanal debe ser un entero entre 1 y 65535 (o null para sin límite).",
        );
      }
    }
  }

  return errors;
}

export class SpaceModel {
  /**
   * -----------------------------------------------------------------
   * El método es: normalizeTime
   * Su propósito: normalizar una hora a `HH:MM:SS` (o `null` si
   * está vacía); cualquier otro tipo se devuelve tal cual para que
   * lo rechace la validación de formato.
   * @param {unknown} value - Hora recibida.
   * @returns {string|null|unknown}
   * -----------------------------------------------------------------
   */
  static normalizeTime(value) {
    if (value === null || value === undefined) return null;
    if (typeof value !== "string") return value;
    const trimmed = value.trim();
    if (trimmed === "") return null;
    if (/^([01]\d|2[0-3]):[0-5]\d$/.test(trimmed)) return `${trimmed}:00`;
    return trimmed;
  }

  /**
   * -----------------------------------------------------------------
   * El método es: validateCreate
   * Su propósito: validar el alta de un espacio
   * (`POST /communities/:communityId/spaces`).
   * @param {unknown} data - Cuerpo recibido.
   * @returns {string[]} Errores en español (vacío si es válido).
   * -----------------------------------------------------------------
   */
  static validateCreate(data) {
    const body =
      data && typeof data === "object" && !Array.isArray(data) ? data : {};
    const errors = [];

    pushUnknownFields(body, SPACE_CREATE_FIELDS, errors);

    if (typeof body.name !== "string" || body.name.trim().length === 0) {
      errors.push("El nombre del espacio es obligatorio.");
    } else if (body.name.trim().length > MAX_NAME_LENGTH) {
      errors.push(
        `El nombre del espacio no puede superar los ${MAX_NAME_LENGTH} caracteres.`,
      );
    }

    if (!Number.isInteger(body.capacity) || body.capacity < 1 || body.capacity > 65535) {
      errors.push("La capacidad debe ser un entero entre 1 y 65535.");
    }

    errors.push(...validateCommonFields(body));
    return errors;
  }

  /**
   * -----------------------------------------------------------------
   * El método es: validateUpdate
   * Su propósito: validar la edición parcial de un espacio
   * (`PATCH /communities/:communityId/spaces/:spaceId`).
   * @param {unknown} data - Cuerpo recibido.
   * @returns {string[]} Errores en español (vacío si es válido).
   * -----------------------------------------------------------------
   */
  static validateUpdate(data) {
    const body =
      data && typeof data === "object" && !Array.isArray(data) ? data : {};
    const errors = [];

    if (Object.keys(body).length === 0) {
      errors.push("Debe indicar al menos un campo para actualizar.");
      return errors;
    }

    pushUnknownFields(body, SPACE_UPDATE_FIELDS, errors);

    if (Object.hasOwn(body, "name")) {
      if (typeof body.name !== "string" || body.name.trim().length === 0) {
        errors.push("El nombre del espacio no puede estar vacío.");
      } else if (body.name.trim().length > MAX_NAME_LENGTH) {
        errors.push(
          `El nombre del espacio no puede superar los ${MAX_NAME_LENGTH} caracteres.`,
        );
      }
    }

    if (Object.hasOwn(body, "capacity")) {
      if (!Number.isInteger(body.capacity) || body.capacity < 1 || body.capacity > 65535) {
        errors.push("La capacidad debe ser un entero entre 1 y 65535.");
      }
    }

    errors.push(...validateCommonFields(body));
    return errors;
  }

  /**
   * -----------------------------------------------------------------
   * El método es: toSafeSpace
   * Su propósito: proyectar la fila sin datos internos; `price` y
   * `deposit` llegan de MySQL como string decimal y se devuelven
   * como número (el contrato los declara `number`).
   * @param {object|null|undefined} row - Fila de `spaces`.
   * @returns {object|null}
   * -----------------------------------------------------------------
   */
  static toSafeSpace(row) {
    if (!row) return null;

    return {
      id_space: row.id_space,
      id_community: row.id_community,
      name: row.name,
      capacity: row.capacity,
      equipment: row.equipment ?? null,
      open_time: row.open_time ?? null,
      close_time: row.close_time ?? null,
      slot_minutes: row.slot_minutes,
      price: Number(row.price),
      deposit: Number(row.deposit),
      weekly_quota: row.weekly_quota ?? null,
      is_active: row.is_active === 1,
      created_at: row.created_at,
      updated_at: row.updated_at,
    };
  }
}
