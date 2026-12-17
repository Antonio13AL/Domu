  // =============================================================

import { pool } from "../config/database.js";
import { BookingStatus } from "../enums/State.js";

/** Columnas devueltas por el listado y el detalle de reservas. */
const BOOKING_COLUMNS = `
  id_booking, id_community, id_user, space_name, booking_date,
  start_time, end_time, status, deposit_status, reference, notes,
  reviewed_by, reviewed_at, created_at, updated_at
`;

/**
   * Estados que ocupan una franja horaria.
 * @type {ReadonlyArray<string>}
 */
export const BOOKING_BLOCKING_STATUS_VALUES = Object.freeze([
  BookingStatus.IN_PROGRESS,
  BookingStatus.COMPLETED,
]);

/**
   * Campos que puede ordenar el listado de reservas.
 * @type {ReadonlyArray<string>}
 */
export const BOOKING_SORT_FIELDS = Object.freeze([
  "booking_date",
  "start_time",
  "created_at",
  "space_name",
  "status",
  // Compuesto: la franja real de la reserva (fecha + hora de inicio).
  "start",
]);

/** Mapa campo público → columnas SQL del `ORDER BY` (lista blanca). */
const SORTABLE_FIELDS = Object.freeze({
  booking_date: ["booking_date"],
  start_time: ["start_time"],
  created_at: ["created_at"],
  space_name: ["space_name"],
  status: ["status"],
  start: ["booking_date", "start_time"],
});

/** Columnas que `updateBooking` admite modificar (lista blanca). */
const UPDATABLE_COLUMNS = Object.freeze(
  new Set(["space_name", "booking_date", "start_time", "end_time", "notes"]),
);

/**
   * Escapar los comodines de `LIKE` para que el texto se busque literalmente (MySQL usa `\` como escape por defecto).
 * @param {string} value - Texto del usuario.
 * @returns {string} Patrón apto para `LIKE ?`.
 */
function escapeLike(value) {
  return value.replace(/[\\%_]/g, "\\$&");
}

/**
   * Montar el `WHERE` del listado de reservas de una comunidad.
 * @param {number} communityId - `bookings.id_community`.
 * @param {object} [filters] - Filtros ya validados por el servicio.
 * @param {string} [filters.status] - `BookingStatus`.
 * @param {number} [filters.id_user] - Autor de la reserva.
 * @param {string} [filters.space_name] - Nombre del espacio.
 * @param {string} [filters.booking_date] - Fecha exacta (`YYYY-MM-DD`).
 * @param {string} [filters.date_from] - Fecha mínima (`YYYY-MM-DD`).
 * @param {string} [filters.date_to] - Fecha máxima (`YYYY-MM-DD`).
 * @param {string} [filters.search] - Texto (≤ 100) en espacio o notas.
 * @returns {{ clause: string, values: unknown[] }} SQL y valores.
 */
function buildBookingWhere(communityId, filters = {}) {
  const clauses = ["id_community = ?"];
  const values = [communityId];

  if (filters.status) {
    clauses.push("status = ?");
    values.push(filters.status);
  }

  if (filters.id_user) {
    clauses.push("id_user = ?");
    values.push(filters.id_user);
  }

  if (filters.space_name) {
    clauses.push("space_name LIKE ?");
    values.push(`%${escapeLike(filters.space_name)}%`);
  }

  if (filters.booking_date) {
    clauses.push("booking_date = ?");
    values.push(filters.booking_date);
  }

  if (filters.date_from) {
    clauses.push("booking_date >= ?");
    values.push(filters.date_from);
  }

  if (filters.date_to) {
    clauses.push("booking_date <= ?");
    values.push(filters.date_to);
  }

  if (filters.search) {
    const pattern = `%${escapeLike(filters.search)}%`;
    clauses.push("(space_name LIKE ? OR notes LIKE ?)");
    values.push(pattern, pattern);
  }

  return { clause: `WHERE ${clauses.join(" AND ")}`, values };
}

/**
   * Convertir campos normalizados en la cláusula `SET` con lista blanca de columnas.
 * @param {object} fields - Campos normalizados por el servicio.
 * @returns {{ clause: string, values: unknown[], keys: string[] }}
 *   SQL, valores y claves efectivamente escritas.
 */
function buildUpdateSet(fields) {
  const keys = Object.keys(fields).filter((key) => UPDATABLE_COLUMNS.has(key));
  const clause = keys.map((key) => `${key} = ?`).join(", ");
  return { clause, values: keys.map((key) => fields[key]), keys };
}

export class BookingRepository {
  /**
   * Total de reservas de una comunidad para paginar.
   * @param {number} communityId - `bookings.id_community`.
   * @param {object} [filters] - Filtros validados.
   * @returns {Promise<number>} Cantidad de reservas.
   */
  async countByCommunity(communityId, filters = {}) {
    const { clause, values } = buildBookingWhere(communityId, filters);
    const query = `SELECT COUNT(*) AS total FROM bookings ${clause};`;
    const [rows] = await pool.query(query, values);
    return Number(rows[0]?.total ?? 0);
  }

  /**
   * Página de reservas de una comunidad.
   * @param {number} communityId - `bookings.id_community`.
   * @param {object} params - Paginación, orden y filtros.
   * @param {number} params.limit - Tamaño de página.
   * @param {number} params.offset - Desplazamiento.
   * @param {string} [params.sort] - Campo de la lista blanca.
   * @param {"asc" | "desc"} [params.order] - Sentido del orden.
   * @returns {Promise<object[]>} Filas de `bookings`.
   */
  async findByCommunityId(communityId, { limit, offset, sort, order, ...filters }) {
    const { clause, values } = buildBookingWhere(communityId, filters);
    const sortColumns = SORTABLE_FIELDS[sort] ?? SORTABLE_FIELDS.booking_date;
    const direction = order === "desc" ? "DESC" : "ASC";
    const orderBy = [...sortColumns, "id_booking"]
      .map((column) => `${column} ${direction}`)
      .join(", ");

    const query = `
      SELECT ${BOOKING_COLUMNS}
      FROM bookings
      ${clause}
      ORDER BY ${orderBy}
      LIMIT ? OFFSET ?;
    `;
    const [rows] = await pool.query(query, [...values, limit, offset]);
    return rows;
  }

  /**
   * Detalle de una reserva.
   * @param {number} bookingId - `bookings.id_booking`.
   * @returns {Promise<null | object>} Fila o `null`.
   */
  async findById(bookingId) {
    const query = `
      SELECT ${BOOKING_COLUMNS}
      FROM bookings
      WHERE id_booking = ?
      LIMIT 1;
    `;
    const [rows] = await pool.query(query, [bookingId]);
    return rows[0] ?? null;
  }

  /**
   * Franjas ocupadas de un espacio en una fecha (lectura sin bloqueo) para que el servicio calcule la disponibilidad.
   * @param {object} input - Datos de la consulta.
   * @param {number} input.communityId - `bookings.id_community`.
   * @param {string} input.spaceName - Espacio exacto.
   * @param {string} input.bookingDate - Fecha (`YYYY-MM-DD`).
   * @param {number} [input.excludeBookingId] - Reserva que no debe
   * contarse (al editar la propia reserva).
   * @returns {Promise<object[]>} Reservas ocupadas, por hora de inicio.
   */
  async findAvailability({ communityId, spaceName, bookingDate, excludeBookingId = null }) {
    const values = [communityId, spaceName, bookingDate, ...BOOKING_BLOCKING_STATUS_VALUES];
    let exclusion = "";

    if (excludeBookingId !== null && excludeBookingId !== undefined) {
      exclusion = "AND id_booking <> ?";
      values.push(excludeBookingId);
    }

    const query = `
      SELECT ${BOOKING_COLUMNS}
      FROM bookings
      WHERE id_community = ?
        AND space_name = ?
        AND booking_date = ?
        AND status IN (?, ?)
        ${exclusion}
      ORDER BY start_time ASC, id_booking ASC;
    `;
    const [rows] = await pool.query(query, values);
    return rows;
  }

  /**
   * Localizar reservas que se solapan con una franja y bloquearlas (`SELECT ...
   * @param {import("mysql2/promise").PoolConnection} connection -
   * Conexión con transacción iniciada.
   * @param {object} input - Franja a comprobar.
   * @param {number} input.communityId - `bookings.id_community`.
   * @param {string} input.spaceName - Espacio exacto.
   * @param {string} input.bookingDate - Fecha (`YYYY-MM-DD`).
   * @param {string} input.startTime - Inicio (`HH:mm:ss`).
   * @param {string} input.endTime - Fin (`HH:mm:ss`).
   * @param {number} [input.excludeBookingId] - Reserva excluida
   * (edición de la propia reserva).
   * @returns {Promise<object[]>} Reservas solapadas y bloqueadas.
   */
  async findOverlapsForUpdate(
    connection,
    { communityId, spaceName, bookingDate, startTime, endTime, excludeBookingId = null },
  ) {
    if (!connection) {
      throw new TypeError(
        "findOverlapsForUpdate requiere una conexión con transacción abierta.",
      );
    }

    // Solapamiento semiabierto [inicio, fin): la existente empieza antes de que termine la nueva y acaba después de que empiece.
    const values = [
      communityId,
      spaceName,
      bookingDate,
      endTime,
      startTime,
      ...BOOKING_BLOCKING_STATUS_VALUES,
    ];
    let exclusion = "";

    if (excludeBookingId !== null && excludeBookingId !== undefined) {
      exclusion = "AND id_booking <> ?";
      values.push(excludeBookingId);
    }

    const query = `
      SELECT ${BOOKING_COLUMNS}
      FROM bookings
      WHERE id_community = ?
        AND space_name = ?
        AND booking_date = ?
        AND start_time < ?   -- empieza antes de que acabe la nueva
        AND end_time > ?     -- acaba después de que empiece la nueva
        AND status IN (?, ?)
        ${exclusion}
      ORDER BY start_time ASC, id_booking ASC
      FOR UPDATE;
    `;
    const [rows] = await connection.query(query, values);
    return rows;
  }

  /**
   * Insertar una reserva nueva en estado inicial `IN_PROGRESS` ("En curso").
   * @param {import("mysql2/promise").PoolConnection} connection -
   * Conexión con transacción iniciada.
   * @param {object} fields - Datos ya normalizados.
   * @param {number} fields.idCommunity - `bookings.id_community`.
   * @param {number} fields.idUser - `bookings.id_user`.
   * @param {string} fields.spaceName - Espacio exacto.
   * @param {string} fields.bookingDate - Fecha (`YYYY-MM-DD`).
   * @param {string} fields.startTime - Inicio (`HH:mm:ss`).
   * @param {string} fields.endTime - Fin (`HH:mm:ss`).
   * @param {null | string} [fields.notes] - Notas opcionales.
   * @returns {Promise<number>} `bookings.id_booking` generado.
   */
  async createBooking(
    connection,
    {
      idCommunity,
      idUser,
      spaceName,
      bookingDate,
      startTime,
      endTime,
      notes = null,
      depositStatus,
      reference,
    },
  ) {
    if (!connection) {
      throw new TypeError("createBooking requiere una conexión con transacción abierta.");
    }

    const query = `
      INSERT INTO bookings (
        id_community, id_user, space_name, booking_date,
        start_time, end_time, status, deposit_status, reference, notes
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?);
    `;
    const [result] = await connection.query(query, [
      idCommunity,
      idUser,
      spaceName,
      bookingDate,
      startTime,
      endTime,
      // Nace "En curso" (decisión2026-12-16): sin paso de aprobación; el sistema la pasa a `COMPLETED` al superar `end_time`, y el presidente o el autor pueden cancelarla.
      BookingStatus.IN_PROGRESS,
      depositStatus,
      reference,
      notes ?? null,
    ]);
    return Number(result.insertId);
  }

  /**
   * Crear una reserva comprobando el solapamiento dentro de una única transacción.
   * @param {object} fields - Datos ya normalizados.
   * @returns {Promise<{ idBooking: null | number, conflicts: object[] }>}
   *   Identificador creado y conflictos detectados (vacío si se creó).
   */
  async createWithOverlapCheck(fields) {
    const connection = await pool.getConnection();

    try {
      await connection.beginTransaction();

      // Serializa las altas de una misma comunidad: ver
      // `#lockCommunity` para el motivo (gap lock → interbloqueo).
      await this.#lockCommunity(connection, fields.idCommunity);

      // Traducir `idCommunity` a `communityId`: con `fields` en crudo el `id_community` quedaría en `NULL` y el solapamiento no se detectaría.
      const conflicts = await this.findOverlapsForUpdate(connection, {
        communityId: fields.idCommunity,
        spaceName: fields.spaceName,
        bookingDate: fields.bookingDate,
        startTime: fields.startTime,
        endTime: fields.endTime,
      });

      if (conflicts.length > 0) {
        await connection.rollback();
        return { idBooking: null, conflicts };
      }

      const idBooking = await this.createBooking(connection, fields);
      await connection.commit();

      return { idBooking, conflicts: [] };
    } catch (error) {
      await connection.rollback();
      throw error;
    } finally {
      connection.release();
    }
  }

  /**
   * Contar reservas activas de un espacio en una semana ISO (cupo `weekly_quota`).
   * @param {object} params - Parámetros ya validados.
   * @param {number} params.idCommunity - Comunidad.
   * @param {string} params.spaceName - Nombre del espacio.
   * @param {string} params.from - Lunes `YYYY-MM-DD`.
   * @param {string} params.to - Domingo `YYYY-MM-DD`.
   * @returns {Promise<number>} Reservas que consumen cupo.
   */
  async countSpaceWeekBookings({ idCommunity, spaceName, from, to }) {
    const query = `
      SELECT COUNT(*) AS total
      FROM bookings
      WHERE id_community = ?
        AND space_name = ?
        AND booking_date BETWEEN ? AND ?
        AND status IN ('IN_PROGRESS', 'COMPLETED');
    `;
    const [rows] = await pool.query(query, [idCommunity, spaceName, from, to]);
    return Number(rows[0]?.total ?? 0);
  }

  /**
   * Actualizar los campos editables de una reserva en una sentencia (lista blanca).
   * @param {number} bookingId - `bookings.id_booking`.
   * @param {object} fields - Campos normalizados.
   * @returns {Promise<number>} Filas afectadas.
   */
  async updateBooking(bookingId, fields) {
    return this.#applyUpdate(pool, bookingId, fields);
  }

  /**
   * Editar una reserva comprobando el solapamiento dentro de la misma transacción que la escritura.
   * @param {object} input - Edición completa.
   * @param {number} input.bookingId - Reserva que se edita.
   * @param {number} input.communityId - `bookings.id_community`.
   * @param {string} input.spaceName - Espacio definitivo.
   * @param {string} input.bookingDate - Fecha definitiva (`YYYY-MM-DD`).
   * @param {string} input.startTime - Inicio definitivo (`HH:mm:ss`).
   * @param {string} input.endTime - Fin definitivo (`HH:mm:ss`).
   * @param {object} input.fields - Columnas a escribir (lista blanca).
   * @returns {Promise<{ updated: number, conflicts: object[] }>}
   *   Filas afectadas y conflictos detectados (vacío si se escribió).
   */
  async updateWithOverlapCheck({
    bookingId,
    communityId,
    spaceName,
    bookingDate,
    startTime,
    endTime,
    fields,
  }) {
    const connection = await pool.getConnection();

    try {
      await connection.beginTransaction();

      await this.#lockCommunity(connection, communityId);

      const conflicts = await this.findOverlapsForUpdate(connection, {
        communityId,
        spaceName,
        bookingDate,
        startTime,
        endTime,
        excludeBookingId: bookingId,
      });

      if (conflicts.length > 0) {
        await connection.rollback();
        return { updated: 0, conflicts };
      }

      const updated = await this.#applyUpdate(connection, bookingId, fields);
      await connection.commit();

      return { updated, conflicts: [] };
    } catch (error) {
      await connection.rollback();
      throw error;
    } finally {
      connection.release();
    }
  }

  /**
   * Serializar las escrituras que luego comprueban el solapamiento de una comunidad sobre su fila.
   * @param {import("mysql2/promise").PoolConnection} connection -
   * Conexión con transacción iniciada.
   * @param {number} communityId - `communities.id_community`.
   * @returns {Promise<void>}
   */
  async #lockCommunity(connection, communityId) {
    await connection.query(
      "SELECT id_community FROM communities WHERE id_community = ? FOR UPDATE;",
      [communityId],
    );
  }

  /**
   * Ejecutar el `UPDATE` de reserva sobre el executor indicado (transacción o pool).
   * @param {{ query: Function }} executor - Conexión o pool.
   * @param {number} bookingId - `bookings.id_booking`.
   * @param {object} fields - Campos normalizados.
   * @returns {Promise<number>} Filas afectadas.
   */
  async #applyUpdate(executor, bookingId, fields) {
    const { clause, values, keys } = buildUpdateSet(fields);
    if (keys.length === 0) return 0;

    const query = `UPDATE bookings SET ${clause} WHERE id_booking = ? LIMIT 1;`;
    const [result] = await executor.query(query, [...values, bookingId]);
    return result.affectedRows;
  }

  /**
   * Poner el estado indicado (hoy solo `CANCELLED`) y dejar rastro de quién y cuándo lo hizo.
   * @param {number} bookingId - `bookings.id_booking`.
   * @param {object} input - Resolución.
   * @param {string} input.status - `BookingStatus`.
   * @param {null | number} [input.reviewedBy] - Presidente que
   * resuelve; `null` cuando el propio vecino cancela.
   * @returns {Promise<number>} Filas afectadas.
   */
  async changeStatus(bookingId, { status, reviewedBy = null }) {
    const query = `
      UPDATE bookings
      SET status = ?, reviewed_by = ?, reviewed_at = NOW()
      WHERE id_booking = ?
      LIMIT 1;
    `;
    const [result] = await pool.query(query, [status, reviewedBy, bookingId]);
    return result.affectedRows;
  }

  /**
   * Marcar `COMPLETED` las reservas con `end_time` pasado (reloj en lectura; UTC + hora local).
   * @returns {Promise<number>} Filas actualizadas.
   */
  async completeExpiredBookings() {
    const query = `
      UPDATE bookings
      SET status = ?
      WHERE status = ?
        AND (booking_date < UTC_DATE()
             OR (booking_date = UTC_DATE() AND end_time <= CURTIME()));
    `;
    const [result] = await pool.query(query, [
      BookingStatus.COMPLETED,
      BookingStatus.IN_PROGRESS,
    ]);
    return result.affectedRows;
  }
}
