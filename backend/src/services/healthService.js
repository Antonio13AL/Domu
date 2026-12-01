// =============================================================
// Servicio de salud (health)
// =============================================================
//
// Reglas de negocio:
//   · `GET /health` (liveness) responde siempre que el proceso
//     viva. No toca la base de datos: si la BD está caída, el
//     proceso sigue vivo y debe seguir respondiendo, para que un
//     reinicio de MySQL no provoque reinicios en cadena del
//     backend.
//   · `GET /health/ready` (readiness) solo responde `200` si
//     MySQL también responde; en caso contrario lanza
//     `503 SERVICE_UNAVAILABLE` para que el balanceador no le
//     mande tráfico.
//   · La versión de MySQL no se expone en la respuesta: es
//     información de fingerprinting y el consumidor solo necesita
//     saber si el recurso está disponible.
//   · Sin objetos `req`/`res` y sin SQL propio: el contacto con la
//     BD vive en el repositorio.
// =============================================================

import { AppError } from "../utils/AppError.js";
import { HealthRepository } from "../repositories/healthRepository.js";

export class HealthService {
  #healthRepository;

  constructor() {
    this.#healthRepository = new HealthRepository();
  }

  /**
   * -----------------------------------------------------------------
   * Método: getLiveness
   * Propósito: estado del proceso para el sondeo de *liveness*.
   * No consulta la base de datos.
   * @returns {{ status: string, uptime_seconds: number, timestamp: string }}
   *   `status` siempre `"ok"`; `uptime_seconds` es el tiempo vivo
   *   del proceso; `timestamp` en ISO 8601 UTC.
   * -----------------------------------------------------------------
   */
  getLiveness() {
    return {
      status: "ok",
      uptime_seconds: Math.floor(process.uptime()),
      timestamp: new Date().toISOString(),
    };
  }

  /**
   * -----------------------------------------------------------------
   * Método: getReadiness
   * Propósito: decidir si el servicio puede recibir tráfico.
   * @returns {Promise<{ status: string, database: string }>}
   *   `{ status: "ready", database: "ok" }` si MySQL responde.
   * @throws {AppError} 503 si la base de datos no responde.
   * -----------------------------------------------------------------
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
