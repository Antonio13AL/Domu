// =============================================================
// Repositorio de salud (health)
// =============================================================
//
// Único punto de la capa de datos que comprueba la disponibilidad
// de MySQL para el sondeo de readiness (`GET /health/ready`).
//
// · Delega en `checkDatabaseConnection()` (`config/database.js`),
//   la misma función que usa `server.js` al arrancar: así existe
//   una sola definición de «la base de datos está viva» en todo el
//   proyecto (SQL `SELECT VERSION()` ya existente, sin escribir
//   consultas nuevas ni `SELECT *`).
// · Devuelve un resultado y no lanza: que la BD no responda es
//   un dato legítimo para este método, no una excepción. Quien
//   decide el código HTTP es el servicio.
// · Se traga la causa a propósito: `checkDatabaseConnection` incluye
//   el destino y el mensaje del driver, y eso no debe salir por la
//   API.
//
// Sin modelo asociado: no hay entidad que representar (precedente:
// `dashboard` también trabaja con cuatro capas).
// =============================================================

import { checkDatabaseConnection } from "../config/database.js";

export class HealthRepository {
  /**
   * -----------------------------------------------------------------
   * Método: ping
   * Propósito: comprobar que MySQL acepta consultas.
   * @returns {Promise<{ database: "ok" | "error" }>} Estado del
   * sondeo. `error` significa «la BD no responde», sin detalle.
   * -----------------------------------------------------------------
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
