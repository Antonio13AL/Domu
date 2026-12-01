// =============================================================
// Controlador de salud (health)
// =============================================================
//
// No extrae datos de la petición (los dos endpoints son públicos y
// sin parámetros): solo llama al servicio y responde con el sobre
// estándar:
//
//   { "status": "success", "data": { ... } }
//
// Los errores se delegan en `next(error)` para que los traduzca el
// `errorHandler` global (de ahí el `503` del readiness). La capa
// no contiene SQL ni reglas de negocio: decidir si el servicio está
// preparado es trabajo de `HealthService`.
//
// Nota: la hora la fija el servidor, nunca el cliente, igual que en
// el panel.
//
// | Método | Ruta            | Código |
// | ------ | --------------- | ------ |
// | GET    | /health         | 200    |
// | GET    | /health/ready   | 200    |
// =============================================================

import { HealthService } from "../services/healthService.js";

export class HealthController {
  #healthService;

  constructor() {
    this.#healthService = new HealthService();
  }

  /**
   * GET /api/v1/health — 200 con el estado del proceso (liveness).
   * No consulta la base de datos.
   */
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

  /**
   * GET /api/v1/health/ready — 200 si MySQL responde; si no,
   * `503 SERVICE_UNAVAILABLE` mediante `errorHandler`.
   */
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
