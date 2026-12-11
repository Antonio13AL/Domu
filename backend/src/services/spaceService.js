// =============================================================
// Servicio de espacios comunes
// =============================================================
//
// Reglas de negocio del catálogo: pertenencia a la comunidad
// (403 para no miembros, 404 para comunidad inexistente), validación
// con `SpaceModel`, normalización de horas/números, traducción del
// duplicado (nombre único por comunidad) a 409 y paginación.
// Nunca toca objetos de Express (`req`, `res`).
// =============================================================

import { AppError } from "../utils/AppError.js";
import { SpaceModel, SPACE_SORTABLE, SPACE_UPDATE_FIELDS } from "../models/Space.js";
import { SpaceRepository } from "../repositories/spaceRepository.js";
import { CommunityRepository } from "../repositories/communityRepository.js";
import { UserRepository } from "../repositories/userRepository.js";
import { buildPagination, parseListParams } from "../utils/pagination.js";

export class SpaceService {
  #spaceRepository;
  #communityRepository;
  #userRepository;

  constructor() {
    this.#spaceRepository = new SpaceRepository();
    this.#communityRepository = new CommunityRepository();
    this.#userRepository = new UserRepository();
  }

  /**
   * -----------------------------------------------------------------
   * El método es: #parseId
   * Su propósito: convertir un id de ruta en entero o rechazarlo.
   * @param {unknown} value - Valor de `req.params`.
   * @param {string} field - Nombre del campo (para el mensaje).
   * @returns {number} Id entero ≥ 1.
   * @throws {AppError} 400 si el identificador no vale.
   * -----------------------------------------------------------------
   */
  #parseId(value, field) {
    const raw = typeof value === "string" ? value.trim() : "";
    const id = /^\d{1,16}$/.test(raw) ? Number(raw) : NaN;

    if (!Number.isSafeInteger(id) || id < 1) {
      throw AppError.validation(`El identificador de ${field} no es válido.`, {
        field,
        received: String(value),
      });
    }

    return id;
  }

  /**
   * -----------------------------------------------------------------
   * El método es: #assertCommunityExists
   * Su propósito: distinguir el 404 (comunidad inexistente) del 403
   * (usuario de otra comunidad).
   * @param {number} communityId - Comunidad.
   * @throws {AppError} 404 si no existe.
   * -----------------------------------------------------------------
   */
  async #assertCommunityExists(communityId) {
    const community = await this.#communityRepository.findById(communityId);
    if (!community) {
      throw AppError.notFound("La comunidad solicitada no existe.");
    }
  }

  /**
   * -----------------------------------------------------------------
   * El método es: #assertMember
   * Su propósito: exigir membresía activa en la comunidad.
   * @param {number} userId - Usuario autenticado.
   * @param {number} communityId - Comunidad.
   * @throws {AppError} 403 si no es miembro.
   * -----------------------------------------------------------------
   */
  async #assertMember(userId, communityId) {
    const isMember = await this.#userRepository.isCommunityMember(userId, communityId);
    if (!isMember) {
      throw AppError.forbidden("No pertenece a esta comunidad.");
    }
  }

  /**
   * -----------------------------------------------------------------
   * El método es: #loadSpaceInCommunity
   * Su propósito: cargar un espacio exigiendo que pertenezca a la
   * comunidad de la ruta (404 si no coincide, para no revelar la
   * existencia de espacios ajenos), tras validar comunidad (404) y
   * membresía (403).
   * @param {number} userId - Usuario autenticado.
   * @param {number} communityId - Comunidad de la ruta.
   * @param {number} spaceId - Espacio de la ruta.
   * @returns {Promise<object>} Fila del espacio.
   * @throws {AppError} 400/403/404.
   * -----------------------------------------------------------------
   */
  async #loadSpaceInCommunity(userId, communityId, spaceId) {
    const cid = this.#parseId(communityId, "communityId");
    const sid = this.#parseId(spaceId, "spaceId");

    await this.#assertCommunityExists(cid);
    await this.#assertMember(userId, cid);

    const space = await this.#spaceRepository.findById(sid);
    if (!space || Number(space.id_community) !== cid) {
      throw AppError.notFound("El espacio solicitado no existe.");
    }

    return space;
  }

  /**
   * -----------------------------------------------------------------
   * El método es: list
   * Su propósito: página del catálogo de espacios de una comunidad.
   * @param {number} userId - Usuario autenticado.
   * @param {unknown} communityId - `req.params.communityId`.
   * @param {object} query - `req.query` (paginación, orden, search).
   * @returns {Promise<{ spaces: object[], pagination: object }>}
   * @throws {AppError} 400/403/404.
   * -----------------------------------------------------------------
   */
  async list(userId, communityId, query = {}) {
    const id = this.#parseId(communityId, "communityId");

    const params = parseListParams(query, {
      allowed: SPACE_SORTABLE,
      defaultField: "name",
      defaultOrder: "asc",
    });

    await this.#assertCommunityExists(id);
    await this.#assertMember(userId, id);

    const [total, rows] = await Promise.all([
      this.#spaceRepository.countByCommunity(id, { search: params.search }),
      this.#spaceRepository.findByCommunityId(id, {
        limit: params.limit,
        offset: params.offset,
        sort: params.sort,
        order: params.order,
        search: params.search,
      }),
    ]);

    return {
      spaces: rows.map((row) => SpaceModel.toSafeSpace(row)),
      pagination: buildPagination({ page: params.page, limit: params.limit, total }),
    };
  }

  /**
   * -----------------------------------------------------------------
   * El método es: create
   * Su propósito: crear un espacio del catálogo (solo presidente y
   * miembro de la comunidad).
   * @param {number} userId - Usuario autenticado.
   * @param {unknown} communityId - `req.params.communityId`.
   * @param {unknown} input - Cuerpo de la petición.
   * @returns {Promise<{ space: object }>} Espacio creado.
   * @throws {AppError} 400/403/404; 409 si el nombre ya existe.
   * -----------------------------------------------------------------
   */
  async create(userId, communityId, input) {
    const id = this.#parseId(communityId, "communityId");
    await this.#assertCommunityExists(id);
    await this.#assertMember(userId, id);

    const errors = SpaceModel.validateCreate(input);
    if (errors.length > 0) {
      throw AppError.validation("Los datos del espacio no son válidos.", { errors });
    }

    const body = typeof input === "object" && input !== null ? input : {};
    const data = {
      id_community: id,
      name: body.name.trim(),
      capacity: body.capacity,
      equipment:
        typeof body.equipment === "string" && body.equipment.trim() !== ""
          ? body.equipment.trim()
          : null,
      open_time: SpaceModel.normalizeTime(body.open_time),
      close_time: SpaceModel.normalizeTime(body.close_time),
      // La BD aplica estos defaults; aquí se fijan para que la
      // respuesta refrescada los devuelva siempre.
      slot_minutes: body.slot_minutes ?? 60,
      price: Number(body.price ?? 0),
      deposit: Number(body.deposit ?? 0),
      weekly_quota: body.weekly_quota ?? null,
    };

    let insertId;
    try {
      insertId = await this.#spaceRepository.create(data);
    } catch (error) {
      // Nombre único por comunidad (`uq_spaces_community_name`).
      if (error?.errno === 1062 || error?.code === "ER_DUP_ENTRY") {
        throw AppError.conflict(
          "Ya existe un espacio con ese nombre en la comunidad.",
        );
      }
      throw error;
    }

    const row = await this.#spaceRepository.findById(insertId);
    return { space: SpaceModel.toSafeSpace(row) };
  }

  /**
   * -----------------------------------------------------------------
   * El método es: getById
   * Su propósito: detalle de un espacio de la comunidad
   * (`GET /spaces/:communityId/:spaceId`).
   * @param {number} userId - Usuario autenticado.
   * @param {unknown} communityId - `req.params.communityId`.
   * @param {unknown} spaceId - `req.params.spaceId`.
   * @returns {Promise<{ space: object }>} Espacio.
   * @throws {AppError} 400/403/404.
   * -----------------------------------------------------------------
   */
  async getById(userId, communityId, spaceId) {
    const space = await this.#loadSpaceInCommunity(userId, communityId, spaceId);
    return { space: SpaceModel.toSafeSpace(space) };
  }

  /**
   * -----------------------------------------------------------------
   * El método es: update
   * Su propósito: edición parcial de un espacio (solo presidente y
   * miembro de la comunidad).
   * @param {number} userId - Usuario autenticado.
   * @param {unknown} communityId - `req.params.communityId`.
   * @param {unknown} spaceId - `req.params.spaceId`.
   * @param {unknown} input - Cuerpo de la petición.
   * @returns {Promise<{ space: object }>} Espacio actualizado.
   * @throws {AppError} 400/403/404; 409 si el nombre ya existe.
   * -----------------------------------------------------------------
   */
  async update(userId, communityId, spaceId, input) {
    const space = await this.#loadSpaceInCommunity(userId, communityId, spaceId);

    const errors = SpaceModel.validateUpdate(input);
    if (errors.length > 0) {
      throw AppError.validation("Los datos del espacio no son válidos.", { errors });
    }

    const body = typeof input === "object" && input !== null ? input : {};
    const fields = {};

    // Solo campos de la lista blanca, con la misma normalización que
    // en el alta.
    for (const key of SPACE_UPDATE_FIELDS) {
      if (!Object.hasOwn(body, key)) continue;

      let value = typeof body[key] === "string" ? body[key].trim() : body[key];

      if (key === "open_time" || key === "close_time") {
        value = SpaceModel.normalizeTime(body[key]);
      } else if (key === "equipment") {
        value = value === "" ? null : value;
      } else if (key === "price" || key === "deposit") {
        value = Number(value);
      }

      fields[key] = value;
    }

    try {
      await this.#spaceRepository.update(space.id_space, fields);
    } catch (error) {
      if (error?.errno === 1062 || error?.code === "ER_DUP_ENTRY") {
        throw AppError.conflict(
          "Ya existe un espacio con ese nombre en la comunidad.",
        );
      }
      throw error;
    }

    const row = await this.#spaceRepository.findById(space.id_space);
    return { space: SpaceModel.toSafeSpace(row) };
  }

  /**
   * -----------------------------------------------------------------
   * El método es: remove
   * Su propósito: borrar un espacio del catálogo (solo presidente y
   * miembro de la comunidad).
   * @param {number} userId - Usuario autenticado.
   * @param {unknown} communityId - `req.params.communityId`.
   * @param {unknown} spaceId - `req.params.spaceId`.
   * @returns {Promise<{ deleted: boolean }>}
   * @throws {AppError} 400/403/404.
   * -----------------------------------------------------------------
   */
  async remove(userId, communityId, spaceId) {
    const space = await this.#loadSpaceInCommunity(userId, communityId, spaceId);

    await this.#spaceRepository.remove(space.id_space);
    return { deleted: true };
  }
}
