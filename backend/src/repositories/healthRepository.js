// Repositorio de salud (health)

import { checkDatabaseConnection } from "../config/database.js";

export class HealthRepository {
  /**
   * Comprobar que MySQL acepta consultas.
   * @returns {Promise<{ database: "ok" | "error" }>} Estado del
   * sondeo. `error` significa "la BD no responde", sin detalle.
   */
  async ping() {
    try {
      await checkDatabaseConnection();
      return { database: "ok" };
    } catch {
      return { database: "error" };
    }
  }
}
