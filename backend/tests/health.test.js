// =============================================================
// Tests de integración de salud (health).
// =============================================================
//
// Nivel: integración — Vitest + Supertest contra la pila real.
// Cubre los dos endpoints públicos de sondeo:
//
//   · `GET /health`        → liveness (solo el proceso)
//   · `GET /health/ready`  → readiness (proceso + MySQL)
//
// Caso central del fichero: cerrar el pool y comprobar que la
// distinción es real — el liveness sigue respondiendo `200`
// (para no provocar reinicios en cadena cuando solo se cae MySQL)
// y el readiness responde `503 SERVICE_UNAVAILABLE` sin filtrar
// el motivo técnico. Por eso ese bloque va el último: el pool
// queda inutilizable para el resto del fichero.
//
// Aislamiento: cada fichero de test corre en su propio worker, así
// que cerrar el pool aquí no afecta a las demás suites.
// =============================================================

import request from "supertest";
import { afterAll, describe, expect, it } from "vitest";

// ---------------------------------------------------------------
// 1. Entorno: apuntar a `domu_test` ANTES de cargar la aplicación.
//    `dotenv` no pisa las variables ya definidas, así que este
//    `DB_NAME` gana sobre el de `.env`. El reset y el seed los hace
//    `tests/global-setup.js` una única vez para toda la suite.
// ---------------------------------------------------------------
process.env.NODE_ENV = "test";
process.env.DB_NAME = "domu_test";

// 2. La app se importa después: su pool ya apunta a `domu_test`.
const { default: app } = await import("../src/app.js");
const { closePool } = await import("../src/config/database.js");

const BASE = "/api/v1";

// El pool se cierra dentro del último bloque (caso 503); este
// `afterAll` lo repite por convención con el resto de suites y se
// protege por si ya está cerrado.
afterAll(async () => {
  try {
    await closePool();
  } catch {
    // Pool ya cerrado por el caso de readiness con BD caída.
  }
});

// ===============================================================
// Liveness: solo comprueba que el proceso responde; nunca toca MySQL
// (si lo hiciera, una caída de BD dispararía reinicios en cadena).
describe("GET /health — liveness", () => {
  // Sin token a propósito: los sondeos de liveness llegan sin
  // credenciales, así que el endpoint debe ser público.
  it("responde 200 sin token: es un endpoint público", async () => {
    const response = await request(app).get(`${BASE}/health`);

    expect(response.status).toBe(200);
    expect(response.body.status).toBe("success");
  });

  // Contrato del payload: si cambian los nombres o tipos de `status`,
  // `uptime` o `timestamp`, se rompen los paneles de monitorización.
  it("devuelve status ok, uptime y timestamp ISO 8601 UTC", async () => {
    const response = await request(app).get(`${BASE}/health`);
    const { status, uptime_seconds: uptime, timestamp } = response.body.data;

    expect(status).toBe("ok");
    expect(typeof uptime).toBe("number");
    expect(uptime).toBeGreaterThanOrEqual(0);
    // ISO 8601: `2026-12-01T10:09:56.924Z`
    expect(timestamp).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/);
  });

  // Riesgo que cubre: un endpoint abierto no debe convertirse en una
  // ventana de fuga de credenciales ni de topología de la BD.
  it("no expone datos internos ni de la base de datos", async () => {
    const response = await request(app).get(`${BASE}/health`);
    const raw = JSON.stringify(response.body);

    expect(raw).not.toMatch(/password|token|secret/i);
    expect(raw).not.toMatch(/mysql|domu_test|ECONNREFUSED|DATABASE_UNAVAILABLE/i);
  });
});

// ===============================================================
// Readiness: además del proceso, exige que MySQL responda, para que
// el balanceador saque el nodo del servicio mientras la BD no conteste.
describe("GET /health/ready — readiness", () => {
  // Mismo contrato público que /health: el sondeo de disponibilidad
  // también viaja sin credenciales.
  it("responde 200 sin token: es un endpoint público", async () => {
    const response = await request(app).get(`${BASE}/health/ready`);

    expect(response.status).toBe(200);
    expect(response.body.status).toBe("success");
  });

  // `toEqual` es estricto: si el endpoint colara campos extra
  // (versiones, tiempos internos…), el contrato roto saltaría aquí.
  it("declara ready y database ok cuando MySQL responde", async () => {
    const response = await request(app).get(`${BASE}/health/ready`);

    expect(response.status).toBe(200);
    expect(response.body.data).toEqual({ status: "ready", database: "ok" });
  });

  // Un patrón `x.y.z` en la respuesta delataría la versión exacta de
  // MySQL instalada (huella útil para un atacante).
  it("no expone la versión de MySQL (evita fingerprinting)", async () => {
    const response = await request(app).get(`${BASE}/health/ready`);

    expect(JSON.stringify(response.body)).not.toMatch(/\d+\.\d+\.\d+/);
  });
});

// ===============================================================
// Bloque final: obliga a la BD caída para ejercitar el 503.
// ===============================================================
describe("GET /health y /health/ready con la base de datos caída", () => {
  // Con el pool cerrado el liveness sigue vivo: evita bucles de
  // reinicio cuando solo se cae MySQL y no la aplicación.
  it("el liveness sigue respondiendo 200: no depende de MySQL", async () => {
    await closePool();

    const response = await request(app).get(`${BASE}/health`);

    expect(response.status).toBe(200);
    expect(response.body.data.status).toBe("ok");
  });

  // 503 con código estándar: el balanceador retira el nodo en cuanto
  // el readiness deja de responder 200.
  it("el readiness responde 503 SERVICE_UNAVAILABLE", async () => {
    const response = await request(app).get(`${BASE}/health/ready`);

    expect(response.status).toBe(503);
    expect(response.body.status).toBe("error");
    expect(response.body.error.code).toBe("SERVICE_UNAVAILABLE");
    // `details` solo se emite en `VALIDATION_ERROR`.
    expect(response.body.error.details).toBeNull();
  });

  // Mensaje comprensible para el operador, pero sin causas técnicas
  // internas ni trazas que un atacante pudiera aprovechar.
  it("el 503 no filtra el motivo técnico ni el stack trace", async () => {
    const response = await request(app).get(`${BASE}/health/ready`);
    const raw = JSON.stringify(response.body);

    expect(raw).toMatch(/base de datos no responde/);
    expect(raw).not.toMatch(/mysql|domu_test|ECONNREFUSED|DATABASE_UNAVAILABLE/i);
    expect(raw).not.toMatch(/at .*\.js:|stack/i);
  });
});
