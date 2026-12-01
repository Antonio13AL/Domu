// =============================================================
// Rutas de salud (health).
// =============================================================
//
// Se monta en `/health` (el prefijo lo aporta `index.js`), así que
// aquí solo se declaran rutas relativas a ese prefijo. La tabla
// muestra la ruta pública completa.
//
// | Método | Ruta            | Rol    | Descripción                       |
// | ------ | --------------- | ------ | --------------------------------- |
// | GET    | /health         | Público | Liveness: el proceso está vivo   |
// | GET    | /health/ready   | Público | Readiness: el proceso + MySQL    |
//
// Públicas: no llevan `authenticateToken` porque los sondajes de
// Docker, del balanceador y del monitor no disponen de JWT. Tampoco
// llevan rate limit propio: les aplica el global de `/api/v1`
// (`app.js`), que es el que documenta el `429` de la especificación
// y evita convertir el endpoint en un vector de denegación.
//
// `GET /` y `GET /ready` no colisionan: son 0 y 1 segmento.
//
// Sin lógica de negocio: solo controlador.
// =============================================================

import { Router } from "express";

import { HealthController } from "../controllers/healthController.js";

const router = Router();
const controller = new HealthController();

router.get("/", controller.liveness);
router.get("/ready", controller.readiness);

export default router;
