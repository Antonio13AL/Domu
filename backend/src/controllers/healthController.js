// Controlador de salud (health)

import { HealthService } from "../services/healthService.js";

export class HealthController {
  #healthService;

  constructor() {
    this.#healthService = new HealthService();
  }

  liveness = async (req, res, next) => {
    try {
      const health = this.#healthService.getLiveness();

      return res.status(200).json({
        status: "success",
        data: health,
      });
    } catch (error) {
      next(error);
    }
  };

  readiness = async (req, res, next) => {
    try {
      const readiness = await this.#healthService.getReadiness();

      return res.status(200).json({
        status: "success",
        data: readiness,
      });
    } catch (error) {
      next(error);
    }
  };
}
