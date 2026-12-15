// Controlador del panel (dashboard)

import { DashboardService } from "../services/dashboardService.js";

export class DashboardController {
  #dashboardService;

  constructor() {
    this.#dashboardService = new DashboardService();
  }

  getSummary = async (req, res, next) => {
    try {
      const summary = await this.#dashboardService.getSummary(req.user.id);

      return res.status(200).json({
        status: "success",
        data: { summary },
      });
    } catch (error) {
      next(error);
    }
  };
}
