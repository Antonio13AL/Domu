// Rutas de salud (health).
//
// | Método | Ruta            | Rol    | Descripción                       |
// | ------ | --------------- | ------ | --------------------------------- |
// | GET    | /health         | Público | Liveness: el proceso está vivo   |
// | GET    | /health/ready   | Público | Readiness: el proceso + MySQL    |

import { Router } from "express";

import { HealthController } from "../controllers/healthController.js";

const router = Router();
const controller = new HealthController();

router.get("/", controller.liveness);
router.get("/ready", controller.readiness);

export default router;
