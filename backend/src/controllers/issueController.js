// Controlador de incidencias

import { IssueService } from "../services/issueService.js";

export class IssueController {
  #issueService;

  constructor() {
    this.#issueService = new IssueService();
  }

  list = async (req, res, next) => {
    try {
      const { issues, pagination } = await this.#issueService.list(
        req.params.communityId,
        req.query,
        req.user.id,
      );

      return res.status(200).json({
        status: "success",
        data: { issues, ...pagination },
      });
    } catch (error) {
      next(error);
    }
  };

  create = async (req, res, next) => {
    try {
      const { issue } = await this.#issueService.create(
        req.params.communityId,
        req.body,
        req.user.id,
      );

      return res.status(201).json({
        status: "success",
        data: { issue },
      });
    } catch (error) {
      next(error);
    }
  };

  getById = async (req, res, next) => {
    try {
      const { issue } = await this.#issueService.getById(req.params.issueId, req.user.id);

      return res.status(200).json({
        status: "success",
        data: { issue },
      });
    } catch (error) {
      next(error);
    }
  };

  update = async (req, res, next) => {
    try {
      const { issue } = await this.#issueService.update(
        req.params.issueId,
        req.body,
        req.user.id,
        req.user.role,
      );

      return res.status(200).json({
        status: "success",
        data: { issue },
      });
    } catch (error) {
      next(error);
    }
  };

  changeStatus = async (req, res, next) => {
    try {
      const { issue } = await this.#issueService.changeStatus(
        req.params.issueId,
        req.body,
        req.user.id,
      );

      return res.status(200).json({
        status: "success",
        data: { issue },
      });
    } catch (error) {
      next(error);
    }
  };

  remove = async (req, res, next) => {
    try {
      const { deleted } = await this.#issueService.remove(req.params.issueId, req.user.id);

      return res.status(200).json({
        status: "success",
        data: { deleted },
      });
    } catch (error) {
      next(error);
    }
  };

  listUpdates = async (req, res, next) => {
    try {
      const { updates } = await this.#issueService.listUpdates(
        req.params.issueId,
        req.user.id,
      );

      return res.status(200).json({
        status: "success",
        data: { updates },
      });
    } catch (error) {
      next(error);
    }
  };

  createUpdate = async (req, res, next) => {
    try {
      const { update } = await this.#issueService.createUpdate(
        req.params.issueId,
        req.body,
        req.user.id,
        req.user.role,
      );

      return res.status(201).json({
        status: "success",
        data: { update },
      });
    } catch (error) {
      next(error);
    }
  };

  assign = async (req, res, next) => {
    try {
      const { issue } = await this.#issueService.assignTechnician(
        req.params.issueId,
        req.body,
        req.user.id,
      );

      return res.status(200).json({
        status: "success",
        data: { issue },
      });
    } catch (error) {
      next(error);
    }
  };
}
