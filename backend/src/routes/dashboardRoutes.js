// Rutas del panel (dashboard)
//
// | Método | Ruta                 | Rol     | Descripción       |
// | ------ | -------------------- | ------- | ----------------- |
// | GET    | /dashboard/summary   | Miembro | KPIs según el rol |

import { Router } from "express";

import { DashboardController } from "../controllers/dashboardController.js";
import { authenticateToken } from "../middlewares/auth.js";

const router = Router();
const controller = new DashboardController();

router.get("/dashboard/summary", authenticateToken, controller.getSummary);

export default router;
