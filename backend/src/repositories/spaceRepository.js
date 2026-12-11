// =============================================================
// Repositorio de espacios comunes — SQL parametrizado.
// =============================================================
//
// Catálogo de espacios de cada comunidad (`spaces`, tabla única
// referenciada por `id_community`). Solo se usa `pool.query()` con
// parámetros `?` y columnas enumeradas: nunca `SELECT *` ni
// concatenación de valores del usuario.
// =============================================================

import { pool } from "../config/database.js";

/** Columnas del catálogo (enumeradas; nunca `SELECT *`). */
const SPACE_COLUMNS = `
  id_space, id_community, name, capacity, equipment, open_time, close_time,
  slot_minutes, price, deposit, weekly_quota, is_active, created_at, updated_at
`;

/** Campos que puede ordenar el listado (mapeo a columnas). */
const SPACE_SORT_COLUMNS = Object.freeze({
  name: "name",
  price: "price",
  created_at: "created_at",
});

/** Campos que puede escribir `update` (anti mass-assignment). */
const SPACE_UPDATABLE = new Set([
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

/**
 * -----------------------------------------------------------------
 * La función es: escapeLike
 * Lo usamos para escapar los comodines de `LIKE` para que `search` se
 * busque literalmente.
 * @param {string} value - Texto del usuario.
 * @returns {string} Patrón apto para `LIKE ?`.
 * -----------------------------------------------------------------
 */
function escapeLike(value) {
  return value.replace(/[\\%_]/g, "\\$&");
}

export class SpaceRepository {
  /**
   * -----------------------------------------------------------------
   * El método es: countByCommunity
   * Su propósito: contar los espacios de una comunidad (para la
   * paginación del catálogo).
   * @param {number} communityId - Comunidad.
   * @param {object} [filters] - Filtros validados.
   * @param {string} [filters.search] - Texto de búsqueda (≤ 100).
   * @returns {Promise<number>} Cantidad de espacios.
   * -----------------------------------------------------------------
   */
  async countByCommunity(communityId, filters = {}) {
    let query = "SELECT COUNT(*) AS total FROM spaces WHERE id_community = ?";
    const values = [communityId];

    if (filters.search) {
      query += " AND name LIKE ?";
      values.push(`%${escapeLike(filters.search)}%`);
    }
    query += ";";

    const [rows] = await pool.query(query, values);
    return Number(rows[0]?.total ?? 0);
  }

  /**
   * -----------------------------------------------------------------
   * El método es: findByCommunityId
   * Su propósito: página del catálogo de espacios de una comunidad.
   * @param {number} communityId - Comunidad.
   * @param {object} params - Paginación y orden ya validados.
   * @param {number} params.limit - Tamaño de página (1-100).
   * @param {number} params.offset - Desplazamiento.
   * @param {string} params.sort - Campo de la lista blanca.
   * @param {"asc" | "desc"} params.order - Dirección.
   * @param {string} [params.search] - Filtro por nombre.
   * @returns {Promise<object[]>} Filas del catálogo.
   * -----------------------------------------------------------------
   */
  async findByCommunityId(communityId, { limit, offset, sort, order, ...filters }) {
    const clauses = ["id_community = ?"];
    const values = [communityId];

    if (filters.search) {
      clauses.push("name LIKE ?");
      values.push(`%${escapeLike(filters.search)}%`);
    }

    const sortColumn = SPACE_SORT_COLUMNS[sort] ?? SPACE_SORT_COLUMNS.name;
    const direction = order === "desc" ? "DESC" : "ASC";

    const query = `
      SELECT ${SPACE_COLUMNS}
      FROM spaces
      WHERE ${clauses.join(" AND ")}
      ORDER BY ${sortColumn} ${direction}, id_space ASC
      LIMIT ? OFFSET ?;
    `;
    const [rows] = await pool.query(query, [...values, limit, offset]);
    return rows;
  }

  /**
   * -----------------------------------------------------------------
   * El método es: findById
   * Su propósito: cargar un espacio por su identificador.
   * @param {number} spaceId - `spaces.id_space`.
   * @returns {Promise<object|null>} Fila o `null`.
   * -----------------------------------------------------------------
   */
  async findById(spaceId) {
    const query = `
      SELECT ${SPACE_COLUMNS}
      FROM spaces
      WHERE id_space = ?
      LIMIT 1;
    `;
    const [rows] = await pool.query(query, [spaceId]);
    return rows[0] ?? null;
  }

  /**
   * -----------------------------------------------------------------
   * El método es: create
   * Su propósito: insertar un espacio del catálogo.
   * @param {object} spaceData - Datos ya normalizados por el servicio.
   * @returns {Promise<number>} `insertId`.
   * @throws {Error} 1062 si el nombre ya existe en la comunidad.
   * -----------------------------------------------------------------
   */
  async create(spaceData) {
    const query = `
      INSERT INTO spaces
        (id_community, name, capacity, equipment, open_time, close_time,
         slot_minutes, price, deposit, weekly_quota)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?);
    `;
    const [result] = await pool.query(query, [
      spaceData.id_community,
      spaceData.name,
      spaceData.capacity,
      spaceData.equipment,
      spaceData.open_time,
      spaceData.close_time,
      spaceData.slot_minutes,
      spaceData.price,
      spaceData.deposit,
      spaceData.weekly_quota,
    ]);
    return result.insertId;
  }

  /**
   * -----------------------------------------------------------------
   * El método es: findByName
   * Su propósito: resolver un `space_name` contra el catálogo de la
   * comunidad (validación en `POST /bookings`).
   * @param {number} communityId - Comunidad.
   * @param {string} name - Nombre del espacio.
   * @returns {Promise<object|null>} Fila o `null` si no está en el
   *   catálogo.
   * -----------------------------------------------------------------
   */
  async findByName(communityId, name) {
    const query = `
      SELECT ${SPACE_COLUMNS}
      FROM spaces
      WHERE id_community = ?
        AND name = ?
      LIMIT 1;
    `;
    const [rows] = await pool.query(query, [communityId, name]);
    return rows[0] ?? null;
  }

  /**
   * -----------------------------------------------------------------
   * El método es: update
   * Su propósito: actualizar un espacio con lista blanca de columnas.
   * @param {number} spaceId - `spaces.id_space`.
   * @param {object} fields - Campos ya validados por el servicio.
   * @returns {Promise<number>} Filas afectadas.
   * @throws {TypeError} Si un campo está fuera de la lista blanca.
   * -----------------------------------------------------------------
   */
  async update(spaceId, fields) {
    const entries = Object.entries(fields).filter(([key]) => SPACE_UPDATABLE.has(key));

    if (entries.length === 0 || Object.keys(fields).length !== entries.length) {
      throw new TypeError("SpaceRepository.update: campo fuera de la lista blanca.");
    }

    const sets = entries.map(([key]) => `${key} = ?`);
    const values = entries.map(([, value]) => value);

    const query = `
      UPDATE spaces
      SET ${sets.join(", ")}
      WHERE id_space = ?
      LIMIT 1;
    `;
    const [result] = await pool.query(query, [...values, spaceId]);
    return result.affectedRows;
  }

  /**
   * -----------------------------------------------------------------
   * El método es: remove
   * Su propósito: borrar físicamente un espacio del catálogo (no
   * hay FK desde `bookings`: reservas por nombre).
   * @param {number} spaceId - `spaces.id_space`.
   * @returns {Promise<number>} Filas afectadas.
   * -----------------------------------------------------------------
   */
  async remove(spaceId) {
    const query = `
      DELETE FROM spaces
      WHERE id_space = ?
      LIMIT 1;
    `;
    const [result] = await pool.query(query, [spaceId]);
    return result.affectedRows;
  }
}
