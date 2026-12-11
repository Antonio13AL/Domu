// =============================================================
// Controlador de espacios comunes (catálogo)
// =============================================================
//
// Extrae `req.params`, `req.query` y `req.body`, llama al servicio y
// responde con:
//
//   { "status": "success", "data": { ... } }
//
// Los errores se delegan en `next(error)` para que los traduzca el
// `errorHandler` global. Sin lógica de negocio ni SQL aquí.
// =============================================================

import { SpaceService } from "../services/spaceService.js";

export class SpaceController {
  #spaceService;

  constructor() {
    this.#spaceService = new SpaceService();
  }

  /**
   * GET /api/v1/communities/:communityId/spaces — 200 con la página
   * del catálogo y su paginación.
   */
  list = async (req, res, next) => {
    try {
      const { spaces, pagination } = await this.#spaceService.list(
        req.user.id,
        req.params.communityId,
        req.query,
      );

      return res.status(200).json({
        status: "success",
        data: { spaces, ...pagination },
      });
    } catch (error) {
      next(error);
    }
  };

  /**
   * POST /api/v1/communities/:communityId/spaces — 201 con el
   * espacio creado.
   */
  create = async (req, res, next) => {
    try {
      const { space } = await this.#spaceService.create(
        req.user.id,
        req.params.communityId,
        req.body,
      );

      return res.status(201).json({
        status: "success",
        data: { space },
      });
    } catch (error) {
      next(error);
    }
  };

  /**
   * GET /api/v1/spaces/:communityId/:spaceId — 200 con el detalle
   * de un espacio de la comunidad.
   */
  getById = async (req, res, next) => {
    try {
      const { space } = await this.#spaceService.getById(
        req.user.id,
        req.params.communityId,
        req.params.spaceId,
      );

      return res.status(200).json({
        status: "success",
        data: { space },
      });
    } catch (error) {
      next(error);
    }
  };

  /**
   * PATCH /api/v1/spaces/:communityId/:spaceId — 200 con el espacio
   * actualizado.
   */
  update = async (req, res, next) => {
    try {
      const { space } = await this.#spaceService.update(
        req.user.id,
        req.params.communityId,
        req.params.spaceId,
        req.body,
      );

      return res.status(200).json({
        status: "success",
        data: { space },
      });
    } catch (error) {
      next(error);
    }
  };

  /**
   * DELETE /api/v1/spaces/:communityId/:spaceId — 200 con la
   * confirmación de borrado.
   */
  remove = async (req, res, next) => {
    try {
      const { deleted } = await this.#spaceService.remove(
        req.user.id,
        req.params.communityId,
        req.params.spaceId,
      );

      return res.status(200).json({
        status: "success",
        data: { deleted },
      });
    } catch (error) {
      next(error);
    }
  };
}
