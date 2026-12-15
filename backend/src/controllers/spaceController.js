// Controlador de espacios comunes (catálogo)

import { SpaceService } from "../services/spaceService.js";

export class SpaceController {
  #spaceService;

  constructor() {
    this.#spaceService = new SpaceService();
  }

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
