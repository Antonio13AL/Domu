// Servicio de salud (health)

import { AppError } from "../utils/AppError.js";
import { HealthRepository } from "../repositories/healthRepository.js";

export class HealthService {
  #healthRepository;

  constructor() {
    this.#healthRepository = new HealthRepository();
  }

  /**
   * Estado del proceso para el sondeo de *liveness*.
   * @returns {{ status: string, uptime_seconds: number, timestamp: string }}
   *   `status` siempre `"ok"`; `uptime_seconds` es el tiempo vivo
   *   del proceso; `timestamp` en ISO 8601 UTC.
   */
  getLiveness() {
    return {
      status: "ok",
      uptime_seconds: Math.floor(process.uptime()),
      timestamp: new Date().toISOString(),
    };
  }

  /**
   * Decidir si el servicio puede recibir tráfico.
   * @returns {Promise<{ status: string, database: string }>}
   *   `{ status: "ready", database: "ok" }` si MySQL responde.
   * @throws {AppError} 503 si la base de datos no responde.
   */
  async getReadiness() {
    const { database } = await this.#healthRepository.ping();

    if (database !== "ok") {
      throw AppError.serviceUnavailable(
        "El servicio no está preparado para recibir tráfico: la base de datos no responde.",
      );
    }

    return { status: "ready", database: "ok" };
  }
}
